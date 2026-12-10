"""兩台電腦部署的端到端測試:真的開 Substrate / Channel 的 HTTP+WebSocket 伺服器,
Alice、Bob 走 PartyService(跟 python -m core.runtime alice|bob 同一套)。"""
from __future__ import annotations

import json
import socket
import threading
import time

import httpx
import pytest
import uvicorn
from websockets.sync.client import connect

from core.channel.events import EventHub
from core.channel.relay import ChannelCore
from core.channel.server import create_app as channel_app
from core.channel.tap import EveTap
from core.protocol_base.registry import load_protocols
from core.runtime.app import PartyService
from core.runtime.app import create_app as party_app
from core.runtime.pace import MAX_DELAY_MS
from core.substrate.app import create_app as substrate_app
from core.substrate.client import HttpSubstrateClient
from core.substrate.resources import REGISTRY
from core.substrate.state import Substrate

N = 256


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class _Server:
    def __init__(self, app, port: int) -> None:
        self.server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port,
                                                    log_level="warning", ws="websockets-sansio"))
        self.thread = threading.Thread(target=self.server.run, daemon=True)

    def __enter__(self):
        self.thread.start()
        deadline = time.monotonic() + 10
        while not self.server.started:
            assert time.monotonic() < deadline, "伺服器沒起來"
            time.sleep(0.02)
        return self

    def __exit__(self, *exc) -> None:
        self.server.should_exit = True
        self.thread.join(5)


@pytest.fixture
def deployment():
    protos = load_protocols()
    sp, cp, ap = _free_port(), _free_port(), _free_port()
    env = {
        "SUBSTRATE_HOST": "127.0.0.1", "SUBSTRATE_PORT": str(sp),
        "CHANNEL_HOST": "127.0.0.1", "CHANNEL_PORT": str(cp),
        "SUBSTRATE_TOKEN_ALICE": "s-alice", "SUBSTRATE_TOKEN_BOB": "s-bob",
        "SUBSTRATE_TOKEN_CHANNEL": "s-channel", "SUBSTRATE_TOKEN_UI": "s-ui",
        "CHANNEL_TOKEN_ALICE": "c-alice", "CHANNEL_TOKEN_BOB": "c-bob",
        "CLASSICAL_MAC_KEY": "e2e-key",
        "ROUNDS_N": str(N), "SEC_T_VER": "16", "SEC_EPS_PE_LOG2": "8", "SEC_EPS_PA_LOG2": "8",
    }
    tokens = {r: env[f"SUBSTRATE_TOKEN_{r.upper()}"] for r in ("alice", "bob", "channel", "ui")}
    core = ChannelCore(HttpSubstrateClient(f"http://127.0.0.1:{sp}", "s-channel", "channel"),
                       REGISTRY, EventHub(), EveTap(decision_timeout_ms=2000))
    with _Server(substrate_app(Substrate(REGISTRY), tokens), sp), \
         _Server(channel_app(core, {"alice": "c-alice", "bob": "c-bob"},
                             {"eve_url": "x", "protocols": sorted(protos),
                              "substrate_url": f"http://127.0.0.1:{sp}",
                              "alice_url": f"http://127.0.0.1:{ap}"}), cp):
        bob = PartyService("bob", env, protos, timeout=20)
        alice = PartyService("alice", env, protos, timeout=20)
        threading.Thread(target=bob.serve_forever, daemon=True).start()
        with _Server(party_app(alice), ap):
            yield {"alice": alice, "bob": bob, "channel": cp, "alice_port": ap}
        alice.stop()
        bob.stop()


def _wait_done(alice: PartyService, bob: PartyService, timeout: float = 60) -> None:
    deadline = time.monotonic() + timeout
    while alice.busy.locked() or bob.last is None or bob.busy.locked():
        assert time.monotonic() < deadline, "run 沒有結束"
        time.sleep(0.05)


def _collect(url: str, stop: threading.Event, out: list) -> threading.Thread:
    def run() -> None:
        with connect(url, proxy=None) as ws:
            while not stop.is_set():
                try:
                    out.append(json.loads(ws.recv(timeout=0.2)))
                except TimeoutError:
                    continue

    t = threading.Thread(target=run, daemon=True)
    t.start()
    return t


def test_network_ideal_keys_match(deployment):
    alice, bob = deployment["alice"], deployment["bob"]
    public: list[dict] = []
    stop = threading.Event()
    t = _collect(f"ws://127.0.0.1:{deployment['channel']}/ws/events?stream=public", stop, public)
    time.sleep(0.2)

    r = httpx.post(f"http://127.0.0.1:{deployment['alice_port']}/api/run",
                   json={"protocol": "cluster_dual_chain"}, trust_env=False)
    assert r.status_code == 200 and r.json()["ok"]
    _wait_done(alice, bob)
    stop.set()
    t.join(2)

    assert alice.last.status == "ok", alice.last
    assert bob.last.status == "ok", bob.last
    assert alice.last.key and alice.last.key == bob.last.key

    # 公開串流:有每輪的封包事件,最終金鑰的值不會出現
    names = [e.get("event") for e in public]
    assert names.count("packet.sent") == N
    assert "key.final" in names
    blob = json.dumps(public)
    assert "".join(map(str, alice.last.key)) not in blob

    # 經由 Alice 程式轉接:stream=public 只拿得到公開串流,預設才是 Alice 私有串流
    def backlog(stream: str) -> list[dict]:
        out: list[dict] = []
        url = f"ws://127.0.0.1:{deployment['alice_port']}/ws/events?stream={stream}"
        with connect(url, proxy=None) as ws:
            while True:
                try:
                    out.append(json.loads(ws.recv(timeout=1.0)))
                except TimeoutError:
                    return out

    def alice_chains(events: list[dict]) -> set:
        return {e["data"]["chain"] for e in events
                if e.get("event") == "round.measured" and e.get("actor") == "alice"}

    assert alice_chains(backlog("public")) == {None}
    assert alice_chains(backlog("alice")) == {"KEY", "CHECK"}

    st = httpx.get(f"http://127.0.0.1:{deployment['alice_port']}/api/status",
                   trust_env=False).json()
    assert "key" not in st["last"] and st["last"]["key_length"] == len(alice.last.key)


def test_network_eve_intercept_detected(deployment):
    alice, bob = deployment["alice"], deployment["bob"]
    stop = threading.Event()
    hello: list[dict] = []

    def eve() -> None:
        with connect(f"ws://127.0.0.1:{deployment['channel']}/ws/eve", proxy=None) as ws:
            while not stop.is_set():
                try:
                    msg = json.loads(ws.recv(timeout=0.2))
                except TimeoutError:
                    continue
                if msg.get("type") == "tap.hello":
                    hello.append(msg)
                if msg.get("type") == "tap.offer" and msg.get("control"):
                    ws.send(json.dumps({"v": 1, "type": "tap.decision", "run_id": msg["run_id"],
                                        "round": msg["round"], "action": "measure_resend",
                                        "basis": "Z", "resend": "as_measured"}))

    t = threading.Thread(target=eve, daemon=True)
    t.start()
    time.sleep(0.3)
    assert hello and hello[0]["control"] is True

    assert alice.start_run("cluster_dual_chain", N)
    _wait_done(alice, bob, timeout=120)
    stop.set()
    t.join(2)

    assert alice.last.status == "aborted"
    assert alice.last.reason in ("check_threshold_exceeded", "key_threshold_exceeded")
    assert not alice.last.key and not bob.last.key


def test_peer_socket_rejects_bad_token(deployment):
    from websockets.exceptions import InvalidStatus

    with pytest.raises((InvalidStatus, Exception)):
        with connect(f"ws://127.0.0.1:{deployment['channel']}/ws/peer",
                     additional_headers={"Authorization": "Bearer nope"}, proxy=None) as ws:
            ws.recv(timeout=2)


def test_api_run_rejects_bad_delay(deployment):
    url = f"http://127.0.0.1:{deployment['alice_port']}/api/run"
    for bad in (-1, MAX_DELAY_MS + 1, "300", 1.5, True):
        r = httpx.post(url, json={"delay_ms": bad}, trust_env=False)
        assert r.status_code == 400, bad
        assert "delay_ms" in r.json()["error"]


def test_api_pace_validates_and_reports(deployment):
    """沒在跑也能設(下次開始用);壞值 400;回應與 /api/status 都看得到目前節奏。"""
    base = f"http://127.0.0.1:{deployment['alice_port']}"
    for bad in ({"delay_ms": -1}, {"delay_ms": MAX_DELAY_MS + 1}, {"delay_ms": "300"},
                {"paused": "yes"}, {"paused": 1}):
        assert httpx.post(f"{base}/api/pace", json=bad, trust_env=False).status_code == 400, bad
    r = httpx.post(f"{base}/api/pace", json={"delay_ms": 4000}, trust_env=False)
    assert r.status_code == 200 and r.json()["pace"] == {"delay_ms": 4000, "paused": False}
    assert httpx.get(f"{base}/api/status", trust_env=False).json()["pace"]["delay_ms"] == 4000
    httpx.post(f"{base}/api/pace", json={"delay_ms": 0}, trust_env=False)


def test_run_can_start_paused_and_step_round_by_round(deployment):
    """「初次示範」:/api/run 帶 paused → 一開始就停(第 1 輪也不送);每次 step 只多送一輪;繼續後跑完。"""
    alice = deployment["alice"]
    base = f"http://127.0.0.1:{deployment['alice_port']}"
    post = lambda path, body: httpx.post(f"{base}{path}", json=body, trust_env=False)   # noqa: E731
    assert post("/api/run", {"rounds_n": 8, "paused": "x"}).status_code == 400
    assert post("/api/run", {"protocol": "cluster_dual_chain", "rounds_n": 8, "delay_ms": 0,
                             "paused": True}).status_code == 200

    def settle(want: int) -> int:
        end = time.monotonic() + 10
        while time.monotonic() < end and alice.progress < want:
            time.sleep(0.05)
        time.sleep(0.4)          # 停住了就不會再往前
        return alice.progress

    time.sleep(0.6)          # 一開始就停住:第 1 輪也還沒送
    assert alice.progress == 0 and alice.pacer.to_json()["paused"] is True
    assert post("/api/pace", {"step": True}).status_code == 200
    assert settle(1) == 1
    assert post("/api/pace", {"step": True}).status_code == 200
    assert settle(2) == 2
    assert post("/api/pace", {"paused": False}).status_code == 200
    end = time.monotonic() + 20
    while time.monotonic() < end and alice.busy.locked():
        time.sleep(0.05)
    assert alice.last is not None and alice.last.status == "ok" and alice.progress == 8


def test_briefing_flag_reaches_alice_and_bob_and_sticks(deployment):
    """監控畫面在說明頁 → Channel /api/info 與 Alice / Bob 的 status 都帶 briefing;
    留到改報 on:false 為止(不靠續報)。"""
    alice, bob = deployment["alice"], deployment["bob"]
    stage = f"http://127.0.0.1:{deployment['channel']}"
    base = f"http://127.0.0.1:{deployment['alice_port']}"
    info = lambda: httpx.get(f"{stage}/api/info", trust_env=False).json()["briefing"]      # noqa: E731
    status = lambda: httpx.get(f"{base}/api/status", trust_env=False).json()["briefing"]   # noqa: E731
    assert info() is False and status() is False and bob.status()["briefing"] is False
    for bad in ({}, {"on": 1}, {"on": "yes"}):
        assert httpx.post(f"{stage}/api/briefing", json=bad, trust_env=False).status_code == 400, bad
    for _ in range(2):   # 說明頁 → Demo 步驟 → 再回說明頁
        assert httpx.post(f"{stage}/api/briefing", json={"on": True}, trust_env=False).status_code == 200
        assert info() is True and status() is True and bob.status()["briefing"] is True
        assert alice.status()["briefing"] is True
        httpx.post(f"{stage}/api/briefing", json={"on": False}, trust_env=False)
        assert info() is False and status() is False and bob.status()["briefing"] is False
    # Alice 畫面按 D:經 Alice 程式轉給 Channel,大家一起蓋 / 收
    assert httpx.post(f"{base}/api/briefing", json={"on": "x"}, trust_env=False).status_code == 400
    assert httpx.post(f"{base}/api/briefing", json={"on": True}, trust_env=False).status_code == 200
    assert info() is True and bob.status()["briefing"] is True
    assert bob.set_briefing(False) and info() is False and status() is False


def test_protocol_switch_shared_by_stage_and_alice(deployment):
    """Stage(Channel)與 Alice 畫面點標題切換的是同一個選擇;/api/run 不帶協定就跑選到的那個。"""
    alice, bob = deployment["alice"], deployment["bob"]
    stage = f"http://127.0.0.1:{deployment['channel']}"
    base = f"http://127.0.0.1:{deployment['alice_port']}"
    assert httpx.get(f"{stage}/api/info", trust_env=False).json()["selected"] == "cluster_dual_chain"
    assert httpx.post(f"{stage}/api/protocol", json={"protocol": "nope"}, trust_env=False).status_code == 400

    assert httpx.post(f"{stage}/api/protocol", json={"protocol": "case_chart"}, trust_env=False).json()["ok"]
    assert httpx.get(f"{base}/api/status", trust_env=False).json()["selected"] == "case_chart"
    assert httpx.post(f"{base}/api/protocol", json={"protocol": "cluster_dual_chain"},
                      trust_env=False).json()["ok"]
    assert httpx.get(f"{stage}/api/info", trust_env=False).json()["selected"] == "cluster_dual_chain"

    httpx.post(f"{base}/api/protocol", json={"protocol": "case_chart"}, trust_env=False)
    r = httpx.post(f"{base}/api/run", json={}, trust_env=False)
    assert r.status_code == 200 and r.json()["ok"]
    _wait_done(alice, bob)
    assert alice.last is not None and alice.last.status == "ok", alice.last
    assert bob.last is not None and bob.last.status == "ok" and alice.last.key == bob.last.key


def test_health_and_eve_switch(deployment):
    """Stage 開場自檢燈號 + Eve 開/關(出金鑰模式)。"""
    base = f"http://127.0.0.1:{deployment['channel']}"
    deadline = time.monotonic() + 10
    while True:
        h = httpx.get(f"{base}/api/health", trust_env=False).json()
        if h["bob"] or time.monotonic() > deadline:
            break
        time.sleep(0.1)
    assert h["bob"] is True and h["substrate"] is True
    assert h["phones"] == 0 and h["eve_enabled"] is True
    assert "substrate_url" not in httpx.get(f"{base}/api/info", trust_env=False).json()

    r = httpx.post(f"{base}/api/eve", json={"enabled": False}, trust_env=False)
    assert r.status_code == 200
    assert httpx.get(f"{base}/api/health", trust_env=False).json()["eve_enabled"] is False
    assert httpx.post(f"{base}/api/eve", json={"enabled": "no"}, trust_env=False).status_code == 400


def test_monitor_controls_forward_to_alice(deployment):
    """Demo 控制都在監控畫面(Channel):/api/control、/api/pace、/api/run 原封不動轉給 Alice。"""
    alice, bob = deployment["alice"], deployment["bob"]
    stage = f"http://127.0.0.1:{deployment['channel']}"
    st = httpx.get(f"{stage}/api/control", trust_env=False).json()
    assert st["role"] == "alice" and st["running"] is False and "key" not in (st["last"] or {})
    assert httpx.post(f"{stage}/api/pace", json={"delay_ms": -1}, trust_env=False).status_code == 400
    r = httpx.post(f"{stage}/api/pace", json={"delay_ms": 1500}, trust_env=False)
    assert r.status_code == 200 and r.json()["pace"]["delay_ms"] == 1500
    httpx.post(f"{stage}/api/pace", json={"delay_ms": 0}, trust_env=False)
    r = httpx.post(f"{stage}/api/run", json={"protocol": "cluster_dual_chain", "rounds_n": 64},
                   trust_env=False)
    assert r.status_code == 200 and r.json()["ok"]
    _wait_done(alice, bob)
    assert alice.last is not None and alice.last.status == "ok", alice.last
    # 回看哪一輪:監控畫面直接改 Channel,Alice 的 status 跟著 Channel
    rid = httpx.get(f"{stage}/api/info", trust_env=False).json()["run_id"]
    httpx.post(f"{stage}/api/view", json={"run_id": rid, "round": 3}, trust_env=False)
    assert httpx.get(f"{stage}/api/control", trust_env=False).json()["view"] == {"run_id": rid, "round": 3}
