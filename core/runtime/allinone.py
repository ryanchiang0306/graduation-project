"""單機全套:Substrate + Channel + Alice + Bob 一個指令全開(預演、開發用)。

    python -m core.runtime all

全部綁 127.0.0.1(或 .env 的 ALL_HOST),port 用 .env 的設定或預設 9000/8080/8001/8002。
token 與 MAC 金鑰每次啟動隨機產生,不讀也不寫 .env 的秘密。
兩台電腦的正式部署請用 python -m core.substrate / core.channel / core.runtime alice|bob。
"""
from __future__ import annotations

import os
import secrets
import threading
import time

import uvicorn

from core.channel.events import EventHub
from core.channel.relay import ChannelCore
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
    server = uvicorn.Server(uvicorn.Config(app, host=host, port=port, log_level="warning"))
    threading.Thread(target=server.run, daemon=True).start()
    deadline = time.monotonic() + 15
    while not server.started:
        if time.monotonic() > deadline:
            raise SystemExit(f"{host}:{port} 啟動失敗(port 被佔用?)")
        time.sleep(0.05)
    return server


def main() -> None:
    from dotenv import load_dotenv

    load_dotenv(ROOT / ".env")
    host = os.environ.get("ALL_HOST", "127.0.0.1")
    ports = {k: int(os.environ.get(f"{k}_PORT", d))
             for k, d in (("SUBSTRATE", 9000), ("CHANNEL", 8080), ("ALICE", 8001), ("BOB", 8002))}
    tok = {k: secrets.token_urlsafe(16) for k in
           ("s_alice", "s_bob", "s_channel", "s_ui", "c_alice", "c_bob", "mac")}
    env = {**os.environ,
           "SUBSTRATE_HOST": host, "SUBSTRATE_PORT": str(ports["SUBSTRATE"]),
           "CHANNEL_HOST": host, "CHANNEL_PORT": str(ports["CHANNEL"]),
           "SUBSTRATE_TOKEN_ALICE": tok["s_alice"], "SUBSTRATE_TOKEN_BOB": tok["s_bob"],
           "SUBSTRATE_TOKEN_CHANNEL": tok["s_channel"], "SUBSTRATE_TOKEN_UI": tok["s_ui"],
           "CHANNEL_TOKEN_ALICE": tok["c_alice"], "CHANNEL_TOKEN_BOB": tok["c_bob"],
           "CLASSICAL_MAC_KEY": tok["mac"]}

    protos = load_protocols()
    _serve(substrate_app(Substrate(REGISTRY), {"alice": tok["s_alice"], "bob": tok["s_bob"],
                                               "channel": tok["s_channel"], "ui": tok["s_ui"]}),
           host, ports["SUBSTRATE"])
    core = ChannelCore(
        HttpSubstrateClient(f"http://{host}:{ports['SUBSTRATE']}", tok["s_channel"], "channel"),
        REGISTRY, EventHub(),
        EveTap(decision_timeout_ms=int(env.get("EVE_DECISION_TIMEOUT_MS", "3000")),
               control_timeout_sec=float(env.get("EVE_CONTROL_TIMEOUT_SEC", "10"))))
    eve_url = f"http://{host}:{ports['CHANNEL']}/eve"
    _serve(channel_app(core, {"alice": tok["c_alice"], "bob": tok["c_bob"]},
                       {"eve_url": eve_url, "protocols": sorted(protos)}), host, ports["CHANNEL"])
    bob = PartyService("bob", env, protos)
    threading.Thread(target=bob.serve_forever, daemon=True, name="bob-serve").start()
    alice = PartyService("alice", env, protos)
    _serve(party_app(bob), host, ports["BOB"])
    print(f"Stage  http://{host}:{ports['CHANNEL']}/\nEve    {eve_url}\n"
          f"Alice  http://{host}:{ports['ALICE']}/\nBob    http://{host}:{ports['BOB']}/", flush=True)
    uvicorn.run(party_app(alice), host=host, port=ports["ALICE"], log_level="warning")


if __name__ == "__main__":
    main()
