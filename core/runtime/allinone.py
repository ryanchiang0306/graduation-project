"""一個指令開好 demo。

    python -m core.runtime all   單機全套:Substrate + Channel + Alice + Bob
    python -m core.runtime pc1   兩台電腦的 PC1:Substrate + Channel + Alice(Bob 在 PC2 跑 bob)

都綁 0.0.0.0,同一個 Wi-Fi 的手機可以直接掃 Stage 上的 QR 當 Eve。
all:token 與 MAC 金鑰每次隨機產生,不需要 .env。
pc1:token 讀 .env(要跟 PC2 一樣);Eve 網址用自動偵測到的本機區網 IP。
"""
from __future__ import annotations

import os
import secrets
import socket
import threading
import time

import uvicorn

from core.channel.events import EventHub
from core.channel.relay import ChannelCore
from core.channel.server import WS_IMPL
from core.channel.server import create_app as channel_app
from core.channel.tap import EveTap
from core.protocol_base.registry import ROOT, load_protocols
from core.substrate.app import create_app as substrate_app
from core.substrate.client import HttpSubstrateClient
from core.substrate.resources import REGISTRY
from core.substrate.state import Substrate

from .app import PartyService
from .app import create_app as party_app


def _serve(app, host: str, port: int) -> uvicorn.Server:
    server = uvicorn.Server(uvicorn.Config(app, host=host, port=port, log_level="warning", ws=WS_IMPL))
    threading.Thread(target=server.run, daemon=True).start()
    deadline = time.monotonic() + 15
    while not server.started:
        if time.monotonic() > deadline:
            raise SystemExit(f"{host}:{port} 啟動失敗(port 被佔用?)")
        time.sleep(0.05)
    return server


def lan_ip() -> str:
    """本機的區網 IP。UDP connect 不會真的送封包,也不需要外網。"""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("10.255.255.255", 1))
            return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"


def main(mode: str = "all") -> None:
    from dotenv import load_dotenv

    load_dotenv(ROOT / ".env")
    bind = os.environ.get("DEMO_BIND", "0.0.0.0")
    local = "127.0.0.1"                       # 同一台機器內部互連
    public = os.environ.get("PUBLIC_HOST") or lan_ip()
    ports = {k: int(os.environ.get(f"{k}_PORT", d))
             for k, d in (("SUBSTRATE", 9000), ("CHANNEL", 8080), ("ALICE", 8001), ("BOB", 8002))}
    if mode == "pc1":
        need = ["SUBSTRATE_TOKEN_ALICE", "SUBSTRATE_TOKEN_BOB", "SUBSTRATE_TOKEN_CHANNEL",
                "SUBSTRATE_TOKEN_UI", "CHANNEL_TOKEN_ALICE", "CHANNEL_TOKEN_BOB", "CLASSICAL_MAC_KEY"]
        missing = [k for k in need if not os.environ.get(k)]
        if missing:
            raise SystemExit(f"缺少 .env 設定:{', '.join(missing)}(請先 Copy-Item .env.example .env)")
        tok = {"s_alice": os.environ["SUBSTRATE_TOKEN_ALICE"], "s_bob": os.environ["SUBSTRATE_TOKEN_BOB"],
               "s_channel": os.environ["SUBSTRATE_TOKEN_CHANNEL"], "s_ui": os.environ["SUBSTRATE_TOKEN_UI"],
               "c_alice": os.environ["CHANNEL_TOKEN_ALICE"], "c_bob": os.environ["CHANNEL_TOKEN_BOB"],
               "mac": os.environ["CLASSICAL_MAC_KEY"]}
    else:
        tok = {k: secrets.token_urlsafe(16) for k in
               ("s_alice", "s_bob", "s_channel", "s_ui", "c_alice", "c_bob", "mac")}
    env = {**os.environ,
           "SUBSTRATE_HOST": local, "SUBSTRATE_PORT": str(ports["SUBSTRATE"]),
           "CHANNEL_HOST": local, "CHANNEL_PORT": str(ports["CHANNEL"]),
           "SUBSTRATE_TOKEN_ALICE": tok["s_alice"], "SUBSTRATE_TOKEN_BOB": tok["s_bob"],
           "SUBSTRATE_TOKEN_CHANNEL": tok["s_channel"], "SUBSTRATE_TOKEN_UI": tok["s_ui"],
           "CHANNEL_TOKEN_ALICE": tok["c_alice"], "CHANNEL_TOKEN_BOB": tok["c_bob"],
           "CLASSICAL_MAC_KEY": tok["mac"]}

    protos = load_protocols()
    _serve(substrate_app(Substrate(REGISTRY), {"alice": tok["s_alice"], "bob": tok["s_bob"],
                                               "channel": tok["s_channel"], "ui": tok["s_ui"]}),
           bind, ports["SUBSTRATE"])
    core = ChannelCore(
        HttpSubstrateClient(f"http://{local}:{ports['SUBSTRATE']}", tok["s_channel"], "channel"),
        REGISTRY, EventHub(),
        EveTap(decision_timeout_ms=int(env.get("EVE_DECISION_TIMEOUT_MS", "3000")),
               control_timeout_sec=float(env.get("EVE_CONTROL_TIMEOUT_SEC", "10"))))
    eve_url = f"http://{public}:{ports['CHANNEL']}/eve"
    _serve(channel_app(core, {"alice": tok["c_alice"], "bob": tok["c_bob"]},
                       {"eve_url": eve_url, "protocols": sorted(protos),
                        "substrate_url": f"http://{local}:{ports['SUBSTRATE']}",
                        "alice_url": f"http://{local}:{ports['ALICE']}",
                        "alice_page_url": f"http://{public}:{ports['ALICE']}/",
                        # all:Bob 在同一台;pc1:Bob 在 PC2,Channel 從 Bob 連進來的 IP 推網址
                        # (PC2 與 PC1 用同一份 .env 的 BOB_PORT)
                        **({"bob_page_url": f"http://{public}:{ports['BOB']}/"} if mode == "all"
                           else {"bob_port": ports["BOB"]})}), bind, ports["CHANNEL"])
    lines = [f"Stage(投影)  http://{public}:{ports['CHANNEL']}/",
             f"Eve(手機)    {eve_url}",
             f"Alice        http://{public}:{ports['ALICE']}/"]
    if mode == "all":
        bob = PartyService("bob", env, protos)
        threading.Thread(target=bob.serve_forever, daemon=True, name="bob-serve").start()
        _serve(party_app(bob), bind, ports["BOB"])
        lines.append(f"Bob          http://{public}:{ports['BOB']}/")
    else:
        lines.append(f"PC2 的 .env 請把 SUBSTRATE_HOST、CHANNEL_HOST 設成 {public}")
    alice = PartyService("alice", env, protos)
    lines.append("關閉:按 Ctrl+C")
    print(*lines, sep="\n", flush=True)
    uvicorn.run(party_app(alice), host=bind, port=ports["ALICE"], log_level="warning", ws=WS_IMPL)


if __name__ == "__main__":
    main()
