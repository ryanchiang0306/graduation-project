"""資源註冊(契約 §1.6)。

各協定在自己 package 的 __init__.py 呼叫 register(),Substrate 用 get() 取回。
不符規則一律拋 ResourceError,讓程式啟動失敗,不要吞掉。
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Callable

import numpy as np

from core.qmath import DTYPE, TOL, reduced_density

_NAME = re.compile(r"^[a-z][a-z0-9_]*$")
_QUBIT = re.compile(r"^[a-z][a-z0-9_]*$")


class ResourceError(ValueError):
    """資源定義違反契約 §1.6。"""


@dataclass(frozen=True)
class ResourceSpec:
    name: str                        # 小寫 snake_case,例 "cluster4"
    qubit_names: tuple[str, ...]     # 順序 = 張量積順序(big-endian)
    alice_qubits: tuple[str, ...]
    bob_qubits: tuple[str, ...]
    build: Callable[[], np.ndarray]  # 初始態工廠,回傳 2^n 維 complex128 向量
    description: str


def build_checked(spec: ResourceSpec) -> np.ndarray:
    """呼叫 spec.build() 並驗證回傳向量(規則 1–3)。註冊時與每次配置時都要跑。"""
    psi = spec.build()
    if not isinstance(psi, np.ndarray):
        raise ResourceError(f"{spec.name}: build() 必須回傳 numpy 陣列")
    if psi.dtype != DTYPE:
        raise ResourceError(f"{spec.name}: dtype 必須是 complex128,收到 {psi.dtype}")
    if psi.ndim != 1:
        raise ResourceError(f"{spec.name}: build() 必須回傳一維向量")
    want = 2 ** len(spec.qubit_names)
    if psi.shape[0] != want:
        raise ResourceError(f"{spec.name}: 向量長度 {psi.shape[0]},應為 {want}")
    if not np.all(np.isfinite(psi)):
        raise ResourceError(f"{spec.name}: 向量含 NaN 或 Infinity")
    if abs(np.linalg.norm(psi) - 1.0) > TOL:
        raise ResourceError(f"{spec.name}: ‖ψ‖ ≠ 1(容差 {TOL})")
    return psi.copy()


def _validate_static(spec: ResourceSpec) -> None:
    if not isinstance(spec.name, str) or not _NAME.match(spec.name):
        raise ResourceError(f"資源名稱必須是小寫 snake_case:{spec.name!r}")
    groups = {
        "qubit_names": spec.qubit_names,
        "alice_qubits": spec.alice_qubits,
        "bob_qubits": spec.bob_qubits,
    }
    for field, names in groups.items():
        if not isinstance(names, tuple):
            raise ResourceError(f"{spec.name}: {field} 必須是 tuple")
        if len(set(names)) != len(names):
            raise ResourceError(f"{spec.name}: {field} 有重複名稱")
        for n in names:
            if not isinstance(n, str) or not _QUBIT.match(n):
                raise ResourceError(f"{spec.name}: qubit 名稱不合法:{n!r}")
    if not spec.qubit_names:
        raise ResourceError(f"{spec.name}: qubit_names 不可為空")
    if not spec.bob_qubits:
        raise ResourceError(f"{spec.name}: bob_qubits 不可為空(沒有要送出的 qubit)")
    a, b = set(spec.alice_qubits), set(spec.bob_qubits)
    if a & b:
        raise ResourceError(f"{spec.name}: alice/bob 兩側重疊:{sorted(a & b)}")
    if a | b != set(spec.qubit_names):
        raise ResourceError(f"{spec.name}: alice_qubits ∪ bob_qubits ≠ qubit_names")
    if not callable(spec.build):
        raise ResourceError(f"{spec.name}: build 必須可呼叫")


class Registry:
    """資源表。模組層級有一份預設的 REGISTRY;測試可以自己開一份。"""

    def __init__(self) -> None:
        self._specs: dict[str, ResourceSpec] = {}
        self._public_rho: dict[str, np.ndarray] = {}

    def register(self, spec: ResourceSpec) -> None:
        if not isinstance(spec, ResourceSpec):
            raise ResourceError("register() 只接受 ResourceSpec")
        _validate_static(spec)
        if spec.name in self._specs:
            raise ResourceError(f"資源 {spec.name!r} 已被註冊,不准覆寫")
        psi = build_checked(spec)
        bob_idx = [spec.qubit_names.index(n) for n in spec.bob_qubits]
        rho = reduced_density(psi, bob_idx)
        rho.setflags(write=False)
        self._specs[spec.name] = spec
        self._public_rho[spec.name] = rho

    def get(self, name: str) -> ResourceSpec:
        try:
            return self._specs[name]
        except KeyError:
            raise KeyError(f"未註冊的資源:{name!r}") from None

    def public_bob_rho(self, name: str) -> np.ndarray:
        """公開資源的 Bob 側**初始**約化態(唯讀)。給量子封包的 public_rho 與 /reduced 用。"""
        self.get(name)
        return self._public_rho[name]

    def names(self) -> tuple[str, ...]:
        return tuple(self._specs)


REGISTRY = Registry()


def register(spec: ResourceSpec) -> None:
    REGISTRY.register(spec)


def get(name: str) -> ResourceSpec:
    return REGISTRY.get(name)


def public_bob_rho(name: str) -> np.ndarray:
    return REGISTRY.public_bob_rho(name)
