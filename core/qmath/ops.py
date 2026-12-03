"""子系統套閘、投影測量 + 塌縮、約化密度矩陣。

全部是純函式:吃態向量、回新的態向量,不改輸入。
「誰持有態」是 core/substrate 的事,這裡不管。
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, Sequence

import numpy as np

from .linalg import DTYPE, TOL, H, is_unitary, kron, n_qubits_of

Basis = Literal["Z", "X"]


def _check_targets(targets: Sequence[int], n: int) -> list[int]:
    t = [int(i) for i in targets]
    if not t:
        raise ValueError("targets 不可為空")
    if len(set(t)) != len(t):
        raise ValueError(f"targets 重複:{t}")
    bad = [i for i in t if not 0 <= i < n]
    if bad:
        raise ValueError(f"targets 超出範圍 0..{n - 1}:{bad}")
    return t


def _as_state(state: np.ndarray) -> tuple[np.ndarray, int]:
    s = np.asarray(state, dtype=DTYPE)
    if s.ndim != 1:
        raise ValueError("態向量必須是一維")
    return s, n_qubits_of(s.shape[0])


def apply_gate(
    state: np.ndarray,
    u: np.ndarray,
    targets: Sequence[int],
    *,
    check_unitary: bool = True,
) -> np.ndarray:
    """把 k-qubit 閘 u 套在 targets 上,其餘 qubit 不動。

    targets 的順序 = u 的張量積順序。例:targets=[2,3]、u = H⊗I
    代表 H 作用在 qubit 2、I 作用在 qubit 3。
    """
    psi, n = _as_state(state)
    t = _check_targets(targets, n)
    k = len(t)
    u = np.asarray(u, dtype=DTYPE)
    if u.shape != (2**k, 2**k):
        raise ValueError(f"閘維度 {u.shape} 不符 {k} 個 qubit(需要 {2**k}×{2**k})")
    if check_unitary and not is_unitary(u):
        raise ValueError("閘矩陣不是么正矩陣")

    psi_t = psi.reshape((2,) * n)
    u_t = u.reshape((2,) * (2 * k))
    # u 的輸入軸 (k..2k-1) 對上 psi 的 targets 軸;結果前 k 軸是輸出
    out = np.tensordot(u_t, psi_t, axes=(list(range(k, 2 * k)), t))
    out = np.moveaxis(out, list(range(k)), t)
    return out.reshape(2**n)


def _front(psi: np.ndarray, n: int, t: list[int]) -> np.ndarray:
    """把 targets 軸搬到最前面,攤成 (2**k, 2**(n-k)) 矩陣。"""
    m = np.moveaxis(psi.reshape((2,) * n), t, list(range(len(t))))
    return m.reshape(2 ** len(t), -1)


def probabilities(state: np.ndarray, targets: Sequence[int]) -> np.ndarray:
    """Z 基底下 targets 的邊際機率分佈,長度 2**k,索引照 targets 順序編碼。"""
    psi, n = _as_state(state)
    t = _check_targets(targets, n)
    m = _front(psi, n, t)
    return np.sum(np.abs(m) ** 2, axis=1)


def _index_to_bits(idx: int, k: int) -> tuple[int, ...]:
    return tuple((idx >> (k - 1 - j)) & 1 for j in range(k))


@dataclass(frozen=True)
class MeasureResult:
    outcome: tuple[int, ...]  # 照 targets 順序
    probability: float        # 測到這個結果的機率(測量前)
    state: np.ndarray         # 塌縮後的態(已正規化)


def measure(
    state: np.ndarray,
    targets: Sequence[int],
    basis: Basis = "Z",
    rng: np.random.Generator | None = None,
) -> MeasureResult:
    """投影測量 targets,回傳結果與**塌縮後**的態。

    - basis="Z":投影到 |0⟩/|1⟩
    - basis="X":投影到 |+⟩/|−⟩,outcome 0 ↔ |+⟩、1 ↔ |−⟩
    塌縮後再量同一組 targets、同一基底,一定得到同一結果。
    """
    if basis not in ("Z", "X"):
        raise ValueError(f"basis 只能是 'Z' 或 'X',收到 {basis!r}")
    psi, n = _as_state(state)
    t = _check_targets(targets, n)
    k = len(t)
    rng = rng if rng is not None else np.random.default_rng()

    hk = kron(*([H] * k)) if basis == "X" else None
    if hk is not None:
        psi = apply_gate(psi, hk, t, check_unitary=False)

    m = _front(psi, n, t)
    p = np.sum(np.abs(m) ** 2, axis=1)
    total = p.sum()
    if abs(total - 1.0) > 1e-6:
        raise ValueError(f"態未正規化(‖ψ‖² = {total})")
    p = p / total
    idx = int(rng.choice(2**k, p=p))

    # 投影 + 正規化:只留 targets = idx 那一列
    keep = np.zeros_like(m)
    keep[idx] = m[idx] / np.sqrt(p[idx])
    order = list(range(k))
    post = np.moveaxis(keep.reshape((2,) * n), order, t).reshape(2**n)

    if hk is not None:
        post = apply_gate(post, hk, t, check_unitary=False)

    return MeasureResult(
        outcome=_index_to_bits(idx, k),
        probability=float(p[idx]),
        state=post,
    )


def reduced_density(state: np.ndarray, keep: Sequence[int]) -> np.ndarray:
    """對 keep 以外的 qubit 取偏跡,回傳 keep 的約化密度矩陣(順序照 keep)。

    只給 Substrate 的 GET /reduced(UI 教學)用,協定邏輯不得使用。
    """
    psi, n = _as_state(state)
    t = _check_targets(keep, n)
    m = _front(psi, n, t)
    return m @ m.conj().T


def purity(rho: np.ndarray) -> float:
    """Tr(ρ²)。純態 = 1,k-qubit 最大混態 = 1/2**k。"""
    rho = np.asarray(rho, dtype=DTYPE)
    return float(np.real(np.trace(rho @ rho)))


def is_density_matrix(rho: np.ndarray, tol: float = TOL) -> bool:
    """厄米、跡為 1、半正定。"""
    rho = np.asarray(rho, dtype=DTYPE)
    if rho.ndim != 2 or rho.shape[0] != rho.shape[1]:
        return False
    if not np.allclose(rho, rho.conj().T, atol=tol, rtol=0):
        return False
    if abs(np.trace(rho) - 1) > tol:
        return False
    return bool(np.min(np.linalg.eigvalsh(rho)) >= -tol)
