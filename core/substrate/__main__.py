"""啟動 Substrate:  python -m core.substrate

從 .env 讀 SUBSTRATE_HOST / SUBSTRATE_PORT / SUBSTRATE_TOKEN_*,
並 import protocols/ 底下每個協定 package,讓它們在 __init__.py 註冊資源。
"""
from __future__ import annotations

import importlib
import os
import sys
from pathlib import Path

import uvicorn
from dotenv import load_dotenv

from .app import create_app, tokens_from_env
from .resources import REGISTRY
from .state import Substrate

ROOT = Path(__file__).resolve().parents[2]


def load_protocol_resources() -> None:
    proto = ROOT / "protocols"
    if not proto.is_dir():
        return
    for d in sorted(proto.iterdir()):
        if d.is_dir() and (d / "__init__.py").is_file() and not d.name.startswith((".", "_")):
            importlib.import_module(f"protocols.{d.name}")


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

    load_protocol_resources()
    names = REGISTRY.names()
    print(f"Substrate 已註冊資源:{', '.join(names) if names else '(無)'}")

    uvicorn.run(create_app(Substrate(), tokens), host=host, port=int(port))


if __name__ == "__main__":
    main()
