"""python -m core.runtime alice   (PC1)
python -m core.runtime bob     (PC2)
python -m core.runtime local [N]   單機模擬一次,印出結果
python -m core.runtime all       單機全套(Substrate+Channel+Alice+Bob)
python -m core.runtime pc1       PC1 全套(Substrate+Channel+Alice)
"""
from __future__ import annotations

import sys


def _local(n: int) -> None:
    from core.protocol_base.registry import load_protocols
    from core.protocol_base.types import Ratio, RunParams

    from .local import run_local

    protos = load_protocols()
    for pid, cls in protos.items():
        r = run_local(cls, RunParams(n, 2, 1, Ratio(0, 1), Ratio(0, 1)))
        same = r.alice.key == r.bob.key if r.alice.key else None
        print(f"{pid}: alice={r.alice.status}/{r.alice.reason} bob={r.bob.status}/{r.bob.reason} "
              f"金鑰一致={same} 統計={r.alice.stats}")


if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[1] not in ("alice", "bob", "local", "all", "pc1"):
        sys.exit(__doc__)
    if sys.argv[1] == "local":
        _local(int(sys.argv[2]) if len(sys.argv) > 2 else 1024)
    elif sys.argv[1] in ("all", "pc1"):
        from .allinone import main as all_main

        all_main(sys.argv[1])
    else:
        from .app import main

        main(sys.argv[1])
