"""矩陣 ↔ 契約 §0 的 JSON 格式。

    {"dim": 4, "data": [[[re, im], ...], ...]}   row-major,複數一律 [re, im]

只用在**不簽章**的訊息(Substrate API、量子封包、事件串流)。
古典通道 payload 不准有 float(契約 §0),不要拿這個塞進去。
"""
from __future__ import annotations

import math
from typing import Any

import numpy as np

from .linalg import DTYPE


def matrix_to_json(m: np.ndarray) -> dict[str, Any]:
    m = np.asarray(m, dtype=DTYPE)
    if m.ndim != 2 or m.shape[0] != m.shape[1]:
        raise ValueError(f"只接受方陣,收到 shape {m.shape}")
    return {
        "dim": int(m.shape[0]),
        "data": [[[float(z.real), float(z.imag)] for z in row] for row in m],
    }


def matrix_from_json(obj: dict[str, Any]) -> np.ndarray:
    try:
        dim = obj["dim"]
        data = obj["data"]
    except (KeyError, TypeError) as e:
        raise ValueError("矩陣 JSON 需要 dim 與 data 欄位") from e
    if not isinstance(dim, int) or isinstance(dim, bool) or dim < 1:
        raise ValueError(f"dim 必須是正整數,收到 {dim!r}")
    return complex_rows_to_array(data, dim)


def complex_rows_to_array(data: Any, dim: int | None = None) -> np.ndarray:
    """[[[re,im],...],...] → complex128 方陣。給 POST /gate 的 matrix 欄位用。"""
    if not isinstance(data, list) or not data:
        raise ValueError("矩陣資料必須是非空的二維陣列")
    d = len(data) if dim is None else dim
    if len(data) != d:
        raise ValueError(f"列數 {len(data)} 與 dim {d} 不符")
    out = np.empty((d, d), dtype=DTYPE)
    for i, row in enumerate(data):
        if not isinstance(row, list) or len(row) != d:
            raise ValueError(f"第 {i} 列長度不是 {d}")
        for j, z in enumerate(row):
            out[i, j] = _complex(z, i, j)
    return out


def vector_from_json(data: Any) -> np.ndarray:
    """[[re,im], ...] → complex128 一維向量。給 POST /prepare 的 state 欄位用。"""
    if not isinstance(data, list) or not data:
        raise ValueError("向量資料必須是非空陣列")
    return np.array([_complex(z, i, 0) for i, z in enumerate(data)], dtype=DTYPE)


def _complex(z: Any, i: int, j: int) -> complex:
    if (
        not isinstance(z, list)
        or len(z) != 2
        or not all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in z)
    ):
        raise ValueError(f"元素 [{i}][{j}] 必須是 [re, im] 兩個數字,收到 {z!r}")
    if not (math.isfinite(z[0]) and math.isfinite(z[1])):
        raise ValueError(f"元素 [{i}][{j}] 不是有限值:{z!r}")
    return complex(z[0], z[1])
