#!/usr/bin/env python3
"""產生前端測試用的事件串流 fixture(web/src/lib/__fixtures__/)。

用法:  python tools/make_web_fixtures.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from core.protocol_base.registry import load_protocols  # noqa: E402
from core.protocol_base.types import Ratio, RunParams  # noqa: E402
from core.runtime.local import intercept_all, run_local  # noqa: E402

OUT = ROOT / "web" / "src" / "lib" / "__fixtures__"
N = 12


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    proto = load_protocols()["cluster_dual_chain"]
    params = RunParams(N, 2, 1, Ratio(0, 1), Ratio(0, 1))
    ideal = run_local(proto, params, rng=np.random.default_rng(7))
    eve = run_local(proto, params, eve=intercept_all(), rng=np.random.default_rng(8))
    files = {
        "ideal_public.json": ideal.hub.history("public"),
        "ideal_bob.json": ideal.hub.history("bob"),
        "intercept_public.json": eve.hub.history("public"),
    }
    for name, events in files.items():
        (OUT / name).write_text(json.dumps(events, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"{name}: {len(events)} 筆")
    print(f"ideal: {ideal.alice.status}/{ideal.alice.reason}  "
          f"intercept: {eve.alice.status}/{eve.alice.reason}")


if __name__ == "__main__":
    main()
