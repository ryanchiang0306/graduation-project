"""古典通道 MAC(契約 §3.2)。

簽章與驗章前都先驗證輸入:key 限 ASCII snake_case,值只允許 null、boolean、
安全範圍整數、合法 Unicode 字串、陣列與物件。float 一律拒絕(Python 與 JS 序列化不一致)。
"""
from __future__ import annotations

import hashlib
import hmac
import json
import re
from typing import Any

SAFE_INT = 2**53 - 1
PREFIX = "hmac-sha256:"
_KEY = re.compile(r"^[a-z][a-z0-9_]*$")


class MacInputError(ValueError):
    """訊息內容不符合可簽章的格式。"""


def validate(value: Any, path: str = "$") -> None:
    if value is None or isinstance(value, bool):
        return
    if isinstance(value, int):
        if not -SAFE_INT <= value <= SAFE_INT:
            raise MacInputError(f"{path}: 整數超出 JS 安全範圍")
        return
    if isinstance(value, float):
        raise MacInputError(f"{path}: 古典訊息不准有 float")
    if isinstance(value, str):
        try:
            value.encode("utf-8")
        except UnicodeEncodeError:
            raise MacInputError(f"{path}: 字串含孤立 surrogate") from None
        return
    if isinstance(value, list):
        for i, v in enumerate(value):
            validate(v, f"{path}[{i}]")
        return
    if isinstance(value, dict):
        for k, v in value.items():
            if not isinstance(k, str) or not _KEY.match(k):
                raise MacInputError(f"{path}: key 必須是 ASCII snake_case,收到 {k!r}")
            validate(v, f"{path}.{k}")
        return
    raise MacInputError(f"{path}: 不支援的型別 {type(value).__name__}")


def canonical(msg: dict) -> bytes:
    body = {k: v for k, v in msg.items() if k != "mac"}
    validate(body)
    return json.dumps(
        body, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False
    ).encode("utf-8")


def sign(msg: dict, key: bytes) -> str:
    return PREFIX + hmac.new(key, canonical(msg), hashlib.sha256).hexdigest()


def verify(msg: dict, key: bytes) -> bool:
    mac = msg.get("mac")
    if not isinstance(mac, str):
        return False
    try:
        expected = sign(msg, key)
    except MacInputError:
        return False
    # 一定要用 compare_digest,不准用 ==(時序攻擊)
    return hmac.compare_digest(mac.encode("utf-8"), expected.encode("utf-8"))


def _no_duplicates(pairs: list[tuple[str, Any]]) -> dict:
    out: dict = {}
    for k, v in pairs:
        if k in out:
            raise MacInputError(f"重複的 key:{k!r}")
        out[k] = v
    return out


def loads_strict(text: str) -> Any:
    """解析收到的 JSON,拒絕重複 key 與 NaN/Infinity。"""

    def bad_const(c: str) -> Any:
        raise MacInputError(f"不允許 {c}")

    return json.loads(text, object_pairs_hook=_no_duplicates, parse_constant=bad_const)
