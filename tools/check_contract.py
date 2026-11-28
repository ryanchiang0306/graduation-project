#!/usr/bin/env python3
"""以靜態字樣檢查部分契約規則。CI 發現命中項目時會讓建置失敗。

規則來源:docs/10-contract.md §6、docs/20-ui-guide.md §1
資料夾還不存在時會自動跳過,所以空 repo 也能過。
涵蓋部分 hex 色碼、reduced 呼叫、跨協定 import 與態向量命名。
不檢查事件 schema、執行時權限或所有繞過方式；通過不代表完整契約已驗證。

用法:  python tools/check_contract.py
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PY = ("*.py",)
WEB = ("*.ts", "*.tsx", "*.css")

violations: list[str] = []


def iter_files(rel: str, patterns: tuple[str, ...]):
    base = ROOT / rel
    if not base.is_dir():
        return
    for pat in patterns:
        yield from base.rglob(pat)


def report(path: Path, lineno: int, rule: str, msg: str) -> None:
    violations.append(f"{path.relative_to(ROOT)}:{lineno}  [{rule}] {msg}")


# ---------------------------------------------------------------- R1
# UI 規則 §1:協定前端不得寫死顏色,一律用 tokens.ts
HEX = re.compile(r"#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b")

for f in iter_files("web/src/protocols", WEB):
    for i, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
        if HEX.search(line) and "tokens" not in line:
            report(f, i, "R1", "協定前端不准寫死顏色,改用 web/src/ui/tokens.ts")


# ---------------------------------------------------------------- R2
# 契約 §1.5 / §6:協定不得呼叫 GET /reduced(那是 UI 教學端點)
for f in iter_files("protocols", PY):
    for i, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
        if "/reduced" in line or "get_reduced" in line:
            report(f, i, "R2", "協定不准呼叫 /reduced,那是 UI 教學端點")


# ---------------------------------------------------------------- R3
# 契約 §6:協定不得 import 另一個協定
proto_root = ROOT / "protocols"
if proto_root.is_dir():
    names = [d.name for d in proto_root.iterdir() if d.is_dir() and not d.name.startswith((".", "_"))]
    for mine in names:
        others = [n for n in names if n != mine]
        for f in iter_files(f"protocols/{mine}", PY):
            text = f.read_text(encoding="utf-8")
            for i, line in enumerate(text.splitlines(), 1):
                for other in others:
                    if re.search(rf"\b(?:import|from)\s+.*\bprotocols\.{re.escape(other)}\b", line):
                        report(f, i, "R3", f"協定不准 import 另一個協定({other})")


# ---------------------------------------------------------------- R4
# 契約 §6:協定不得自己存態向量,只能透過 ctx.substrate
SUSPECT = re.compile(r"\b(?:np|numpy)\.(?:array|zeros|ones)\b")

for f in iter_files("protocols", PY):
    text = f.read_text(encoding="utf-8")
    if "state_vector" in text or "statevector" in text:
        for i, line in enumerate(text.splitlines(), 1):
            if "state_vector" in line or "statevector" in line:
                report(f, i, "R4", "協定不准自己持有態向量,一律走 ctx.substrate")


# ---------------------------------------------------------------- 輸出
if violations:
    print("契約檢查失敗:\n", file=sys.stderr)
    for v in violations:
        print(f"  {v}", file=sys.stderr)
    print(f"\n共 {len(violations)} 項違規。規則見 docs/10-contract.md §6", file=sys.stderr)
    sys.exit(1)

print("契約檢查通過。")
