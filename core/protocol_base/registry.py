"""找出 protocols/ 底下的協定。import 時各協定會註冊自己的資源。"""
from __future__ import annotations

import importlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def load_protocols() -> dict[str, type]:
    """import 每個 protocols/<id>/ package,回傳 {spec.id: 協定類別}。"""
    out: dict[str, type] = {}
    base = ROOT / "protocols"
    if not base.is_dir():
        return out
    for d in sorted(base.iterdir()):
        if d.is_dir() and (d / "__init__.py").is_file() and not d.name.startswith((".", "_")):
            mod = importlib.import_module(f"protocols.{d.name}")
            cls = getattr(mod, "PROTOCOL", None)
            if cls is not None:
                out[cls.spec.id] = cls
    return out
