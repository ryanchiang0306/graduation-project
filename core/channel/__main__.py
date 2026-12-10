"""啟動 Channel:  python -m core.channel   (PC1)"""
from __future__ import annotations

import os
import sys

import uvicorn
from dotenv import load_dotenv

from core.protocol_base.registry import ROOT, load_protocols
from core.substrate.client import HttpSubstrateClient
from core.substrate.resources import REGISTRY

from .events import EventHub
from .relay import ChannelCore
from .server import WS_IMPL, create_app
from .tap import EveTap


def main() -> None:
    load_dotenv(ROOT / ".env")
    env = os.environ
    need = ["CHANNEL_HOST", "CHANNEL_PORT", "SUBSTRATE_HOST", "SUBSTRATE_PORT",
            "SUBSTRATE_TOKEN_CHANNEL", "CHANNEL_TOKEN_ALICE", "CHANNEL_TOKEN_BOB"]
    missing = [k for k in need if not env.get(k)]
    if missing:
        sys.exit(f"缺少環境變數:{', '.join(missing)}(請先 Copy-Item .env.example .env)")

    protos = load_protocols()
    print(f"Channel 已載入協定:{', '.join(protos) or '(無)'}")
    substrate = HttpSubstrateClient(
        f"http://{env['SUBSTRATE_HOST']}:{env['SUBSTRATE_PORT']}",
        env["SUBSTRATE_TOKEN_CHANNEL"], "channel")
    tap = EveTap(
        decision_timeout_ms=int(env.get("EVE_DECISION_TIMEOUT_MS", "3000")),
        control_timeout_sec=float(env.get("EVE_CONTROL_TIMEOUT_SEC", "10")),
    )
    core = ChannelCore(substrate, REGISTRY, EventHub(), tap)
    host, port = env["CHANNEL_HOST"], int(env["CHANNEL_PORT"])
    info = {"channel_host": host, "channel_port": port,
            "eve_url": f"http://{host}:{port}/eve", "protocols": sorted(protos),
            "substrate_url": f"http://{env['SUBSTRATE_HOST']}:{env['SUBSTRATE_PORT']}",
            # 監控畫面的開始/暫停轉給 Alice(同一台 PC1)
            "alice_url": f"http://{env.get('ALICE_HOST', '127.0.0.1')}:{env.get('ALICE_PORT', '8001')}"}
    app = create_app(core, {"alice": env["CHANNEL_TOKEN_ALICE"],
                            "bob": env["CHANNEL_TOKEN_BOB"]}, info)
    uvicorn.run(app, host=host, port=port, ws=WS_IMPL)


if __name__ == "__main__":
    main()
