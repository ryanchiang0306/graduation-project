"""基本線性代數:常用閘、張量積、么正性檢查、基底態。

慣例(整個 qmath 共用):
- 態向量是 complex128 的一維陣列,長度 2**n
- qubit 索引 0 = 張量積最左邊 = 最高位元。
  例:n=4 時 |0110⟩ 代表 q0=0, q1=1, q2=1, q3=0,索引值 0b0110 = 6
"""
from __future__ import annotations

from functools import reduce

import numpy as np

DTYPE = np.complex128

#: 么正性 / 正規化的預設容差(契約 §1.2、§1.6:max|U†U−I| ≤ 1e-12、‖ψ‖ 容差 1e-12)
TOL = 1e-12

_S = 1 / np.sqrt(2)

I2 = np.eye(2, dtype=DTYPE)
X = np.array([[0, 1], [1, 0]], dtype=DTYPE)
Y = np.array([[0, -1j], [1j, 0]], dtype=DTYPE)
Z = np.array([[1, 0], [0, -1]], dtype=DTYPE)
H = np.array([[_S, _S], [_S, -_S]], dtype=DTYPE)


def kron(*ops: np.ndarray) -> np.ndarray:
    """多個矩陣或向量的張量積,由左到右。kron(A, B, C) = A ⊗ B ⊗ C。"""
    if not ops:
        raise ValueError("kron 至少要一個參數")
    return reduce(np.kron, (np.asarray(o, dtype=DTYPE) for o in ops))


def is_unitary(u: np.ndarray, tol: float = TOL) -> bool:
    """U†U = I(容差 tol)。非方陣或維度不是 2 的冪次一律回 False。"""
    u = np.asarray(u)
    if u.ndim != 2 or u.shape[0] != u.shape[1]:
        return False
    d = u.shape[0]
    if d < 1 or d & (d - 1) or not np.all(np.isfinite(u)):
        return False
    return bool(np.max(np.abs(u.conj().T @ u - np.eye(d))) <= tol)


def n_qubits_of(dim: int) -> int:
    """維度 → qubit 數。dim 不是 2 的冪次就拋 ValueError。"""
    if dim < 1 or dim & (dim - 1):
        raise ValueError(f"維度 {dim} 不是 2 的冪次")
    return dim.bit_length() - 1


def basis_state(bits: tuple[int, ...] | list[int]) -> np.ndarray:
    """計算基底態 |b0 b1 ... b_{n-1}⟩。"""
    for b in bits:
        if b not in (0, 1):
            raise ValueError(f"位元只能是 0 或 1,收到 {b!r}")
    n = len(bits)
    idx = 0
    for b in bits:
        idx = (idx << 1) | b
    v = np.zeros(2**n, dtype=DTYPE)
    v[idx] = 1
    return v


def norm(state: np.ndarray) -> float:
    return float(np.linalg.norm(state))


def is_normalized(state: np.ndarray, tol: float = TOL) -> bool:
    return abs(norm(state) - 1.0) <= tol
