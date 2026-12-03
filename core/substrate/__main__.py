"""啟動 Substrate:  python -m core.substrate

從 .env 讀 SUBSTRATE_HOST / SUBSTRATE_PORT / SUBSTRATE_TOKEN_*,
並 import protocols/ 底下每個協定 package,讓它們在 __init__.py 註冊資源。
"""
from __future__ import annotations

import os
import sys

import uvicorn
from dotenv import load_dotenv

from core.protocol_base.registry import ROOT, load_protocols

from .app import create_app, tokens_from_env
from .resources import REGISTRY
from .state import Substrate


def main() -> None:
    load_dotenv(ROOT / ".env")
    host = os.environ.get("SUBSTRATE_HOST")
    port = os.environ.get("SUBSTRATE_PORT")
    if not host or not port:
        sys.exit("缺少 SUBSTRATE_HOST / SUBSTRATE_PORT,請先 Copy-Item .env.example .env 並修改")

    tokens = tokens_from_env(os.environ)
    missing = [r for r in ("alice", "bob", "channel") if r not in tokens]
    if missing:
        sys.exit(f"缺少 token:{', '.join('SUBSTRATE_TOKEN_' + r.upper() for r in missing)}")

    load_protocols()
    names = REGISTRY.names()
    print(f"Substrate 已註冊資源:{', '.join(names) if names else '(無)'}")

    uvicorn.run(create_app(Substrate(), tokens), host=host, port=int(port))


if __name__ == "__main__":
    main()
