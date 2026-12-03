"""聯合態持有者。整個系統唯一存放態向量的地方(ADR-001)。

這一層不碰 HTTP;app.py 負責認證後把呼叫者角色傳進來。

保管權(custody)
-----------------
每個 handle 同一時間只屬於一個角色,只有保管者能 gate / measure:

    alloc 後     Alice 側 → alice(永遠留在 Alice 手上)
                 Bob 側   → alice(還在 Alice 實驗室,尚未送出)
    handoff      alice → channel(送上量子通道,Eve tap 期間由 Channel 代操作)
                 channel → bob (交付給 Bob)

只能往前移交,不能退回;Alice 側 handle 不能移交。

刻意沒有的東西
--------------
沒有任何方法回傳執行中的態向量。想知道內容只能 measure,而 measure 一定做投影更新。
"""
from __future__ import annotations

import re
import threading
from dataclasses import dataclass, field
from typing import Literal, Sequence

import numpy as np

from core.qmath import (
    DTYPE,
    TOL,
    Basis,
    apply_gate,
    basis_state,
    is_unitary,
    measure,
)

from .errors import BadRequest, Conflict, Forbidden, NotFound
from .resources import REGISTRY, Registry, build_checked

Role = Literal["alice", "bob", "channel", "ui"]
ROLES: tuple[str, ...] = ("alice", "bob", "channel", "ui")

RUN_ID = re.compile(r"^r-\d{8}T\d{6}Z-[0-9a-f]{6}$")

# 允許的移交:(目前保管者, 新保管者)
_HANDOFFS = {("alice", "channel"), ("channel", "bob")}

_PLUS = np.array([1, 1], dtype=DTYPE) / np.sqrt(2)
_MINUS = np.array([1, -1], dtype=DTYPE) / np.sqrt(2)


@dataclass
class _Group:
    """一次 alloc 的一組 qubit,共用一個態向量。"""

    resource: str
    round: int
    handles: tuple[str, ...]          # 順序 = 張量積順序
    bob_handles: frozenset[str]
    state: np.ndarray
    custody: dict[str, str] = field(default_factory=dict)
    # 最近一次逐顆投影測量後、尚未被其他操作改動的結果:handle → (basis, bit)
    measured: dict[str, tuple[str, int]] = field(default_factory=dict)

    def index(self, h: str) -> int:
        return self.handles.index(h)


@dataclass(frozen=True)
class AllocResult:
    run_id: str
    handles: tuple[str, ...]
    alice_handles: tuple[str, ...]
    bob_handles: tuple[str, ...]


@dataclass(frozen=True)
class MeasureOutcome:
    outcome: tuple[int, ...]
    probability: float


@dataclass(frozen=True)
class ReducedView:
    handles: tuple[str, ...]
    rho: np.ndarray
    purity: float


def _require_role(caller: str, *allowed: str) -> None:
    if caller not in allowed:
        raise Forbidden(f"角色 {caller!r} 不能做這個操作")


def _check_round(round_: object) -> int:
    if not isinstance(round_, int) or isinstance(round_, bool) or round_ < 0:
        raise BadRequest(f"round 必須是非負整數,收到 {round_!r}")
    return round_


def _check_handles(handles: Sequence[str]) -> list[str]:
    hs = list(handles)
    if not hs:
        raise BadRequest("handles 不可為空")
    if not all(isinstance(h, str) for h in hs):
        raise BadRequest("handles 必須是字串")
    if len(set(hs)) != len(hs):
        raise BadRequest(f"handles 重複:{hs}")
    return hs


class Substrate:
    """執行緒安全;FastAPI 的同步端點會在 threadpool 裡並行呼叫。"""

    def __init__(
        self,
        registry: Registry | None = None,
        rng: np.random.Generator | None = None,
    ) -> None:
        self._registry = registry if registry is not None else REGISTRY
        self._rng = rng if rng is not None else np.random.default_rng()
        self._lock = threading.Lock()
        self._active: str | None = None
        self._used_runs: set[str] = set()
        self._groups: dict[str, _Group] = {}        # handle → group(只存 active run)
        self._rounds: dict[int, _Group] = {}        # round → group

    # ------------------------------------------------------------ run 生命週期

    def start_run(self, caller: str, run_id: str) -> None:
        """開新 run。釋放上一個 run 的全部 handle(契約 §7)。只有 Alice 能開。"""
        _require_role(caller, "alice")
        if not isinstance(run_id, str) or not RUN_ID.match(run_id):
            raise BadRequest(f"run_id 格式錯誤:{run_id!r}")
        with self._lock:
            if run_id in self._used_runs:
                raise Conflict(f"run_id 已使用過,不准重用:{run_id}")
            self._release_locked()
            self._used_runs.add(run_id)
            self._active = run_id

    def end_run(self, caller: str, run_id: str) -> None:
        """結束 run 並清掉態。run_id 作廢,之後不能再用。"""
        _require_role(caller, "alice")
        with self._lock:
            self._require_active(run_id)
            self._release_locked()

    @property
    def active_run(self) -> str | None:
        return self._active

    def _release_locked(self) -> None:
        self._active = None
        self._groups.clear()
        self._rounds.clear()

    def _require_active(self, run_id: str) -> None:
        if self._active is None:
            raise Conflict("目前沒有 active run")
        if run_id != self._active:
            raise Conflict(f"run_id 不是 active run:{run_id!r}")

    # ------------------------------------------------------------ 操作

    def alloc(self, caller: str, run_id: str, round_: int, resource: str) -> AllocResult:
        _require_role(caller, "alice")
        r = _check_round(round_)
        try:
            spec = self._registry.get(resource)
        except KeyError as e:
            raise NotFound(e.args[0]) from None
        psi = build_checked(spec)  # 每次配置都重新驗證(契約 §1.6)
        with self._lock:
            self._require_active(run_id)
            if r in self._rounds:
                raise Conflict(f"round {r} 已配置過")
            names = {n: f"q{r}.{n}" for n in spec.qubit_names}
            handles = tuple(names[n] for n in spec.qubit_names)
            g = _Group(
                resource=spec.name,
                round=r,
                handles=handles,
                bob_handles=frozenset(names[n] for n in spec.bob_qubits),
                state=psi,
                custody={h: "alice" for h in handles},
            )
            self._rounds[r] = g
            for h in handles:
                self._groups[h] = g
            return AllocResult(
                run_id=run_id,
                handles=handles,
                alice_handles=tuple(names[n] for n in spec.alice_qubits),
                bob_handles=tuple(names[n] for n in spec.bob_qubits),
            )

    def handoff(self, caller: str, run_id: str, handles: Sequence[str], to: str) -> None:
        """移交保管權。alice→channel(送出)、channel→bob(交付)。"""
        hs = _check_handles(handles)
        if (caller, to) not in _HANDOFFS:
            raise Forbidden(f"不允許 {caller!r} 移交給 {to!r}")
        with self._lock:
            self._require_active(run_id)
            g = self._group_of(hs)
            self._require_custody(g, hs, caller)
            leak = [h for h in hs if h not in g.bob_handles]
            if leak:
                raise Forbidden(f"Alice 側 handle 不能離開 Alice:{leak}")
            for h in hs:
                g.custody[h] = to

    def gate(
        self,
        caller: str,
        run_id: str,
        handles: Sequence[str],
        matrix: np.ndarray,
    ) -> None:
        _require_role(caller, "alice", "bob", "channel")
        hs = _check_handles(handles)
        u = np.asarray(matrix, dtype=DTYPE)
        k = len(hs)
        if u.shape != (2**k, 2**k):
            raise BadRequest(f"矩陣維度 {u.shape} 不符 {k} 個 handle(需要 {2**k}×{2**k})")
        if not np.all(np.isfinite(u)):
            raise BadRequest("矩陣含 NaN 或 Infinity")
        if not is_unitary(u):
            raise BadRequest("矩陣不是么正矩陣(max|U†U−I| > 1e-12)")
        with self._lock:
            self._require_active(run_id)
            g = self._group_of(hs)
            self._require_custody(g, hs, caller)
            idx = [g.index(h) for h in hs]
            g.state = apply_gate(g.state, u, idx, check_unitary=False)
            for h in hs:
                g.measured.pop(h, None)

    def measure(
        self,
        caller: str,
        run_id: str,
        handles: Sequence[str],
        basis: Basis,
    ) -> MeasureOutcome:
        _require_role(caller, "alice", "bob", "channel")
        hs = _check_handles(handles)
        if basis not in ("Z", "X"):
            raise BadRequest(f"basis 只能是 'Z' 或 'X',收到 {basis!r}")
        with self._lock:
            self._require_active(run_id)
            g = self._group_of(hs)
            self._require_custody(g, hs, caller)
            idx = [g.index(h) for h in hs]
            r = measure(g.state, idx, basis, self._rng)
            g.state = r.state
            # 多顆同基底的聯合投影 = 逐顆投影,所以每顆都記成已測量
            for h, bit in zip(hs, r.outcome, strict=True):
                g.measured[h] = (basis, bit)
            return MeasureOutcome(outcome=r.outcome, probability=r.probability)

    def prepare(
        self,
        caller: str,
        run_id: str,
        handles: Sequence[str],
        new_state: np.ndarray,
    ) -> None:
        """把已測量、與其他系統分離的 handle 換成新態(Eve 重送用)。只有 Channel 能呼叫。"""
        _require_role(caller, "channel")
        hs = _check_handles(handles)
        phi = np.asarray(new_state, dtype=DTYPE)
        k = len(hs)
        if phi.shape != (2**k,):
            raise BadRequest(f"state 長度 {phi.shape} 不符 {k} 個 handle(需要 {2**k})")
        if not np.all(np.isfinite(phi)):
            raise BadRequest("state 含 NaN 或 Infinity")
        if abs(np.linalg.norm(phi) - 1.0) > TOL:
            raise BadRequest(f"state 未歸一(容差 {TOL})")
        with self._lock:
            self._require_active(run_id)
            g = self._group_of(hs)
            self._require_custody(g, hs, caller)
            unmeasured = [h for h in hs if h not in g.measured]
            if unmeasured:
                raise Conflict(f"這些 handle 尚未測量、可能仍與其他系統糾纏:{unmeasured}")
            g.state = self._replace_locked(g, hs, phi)
            for h in hs:
                g.measured.pop(h, None)

    def reduced(self, caller: str, run_id: str, round_: int, resource: str) -> ReducedView:
        """公開資源的 Bob 側**初始**約化態。只給 UI 教學用,不看執行中的態。"""
        _require_role(caller, "ui")
        r = _check_round(round_)
        with self._lock:
            self._require_active(run_id)
            g = self._rounds.get(r)
            if g is None or g.resource != resource:
                raise NotFound(f"round {r} 沒有配置資源 {resource!r}")
            spec = self._registry.get(resource)
            handles = tuple(f"q{r}.{n}" for n in spec.bob_qubits)
        rho = self._registry.public_bob_rho(resource)
        return ReducedView(
            handles=handles,
            rho=rho.copy(),
            purity=float(np.real(np.trace(rho @ rho))),
        )

    # ------------------------------------------------------------ 內部

    def _group_of(self, hs: list[str]) -> _Group:
        groups = []
        for h in hs:
            g = self._groups.get(h)
            if g is None:
                raise NotFound(f"active run 裡沒有這個 handle:{h!r}")
            groups.append(g)
        if any(g is not groups[0] for g in groups):
            raise BadRequest("不支援跨輪(跨配置)的聯合操作")
        return groups[0]

    @staticmethod
    def _require_custody(g: _Group, hs: list[str], caller: str) -> None:
        bad = [h for h in hs if g.custody.get(h) != caller]
        if bad:
            raise Forbidden(f"{caller!r} 目前不是這些 handle 的保管者:{bad}")

    @staticmethod
    def _replace_locked(g: _Group, hs: list[str], phi: np.ndarray) -> np.ndarray:
        """ψ = |e⟩_targets ⊗ |rest⟩ → |φ⟩_targets ⊗ |rest⟩。其餘系統的條件態不變。"""
        n = len(g.handles)
        idx = [g.index(h) for h in hs]
        psi = g.state.reshape((2,) * n)
        # 依序用 ⟨e| 收掉 targets(由大索引往小收,前面的軸號才不會位移)
        for i in sorted(idx, reverse=True):
            basis, bit = g.measured[g.handles[i]]
            e = basis_state([bit]) if basis == "Z" else (_PLUS if bit == 0 else _MINUS)
            psi = np.tensordot(e.conj(), psi, axes=([0], [i]))
        if abs(np.linalg.norm(psi) - 1.0) > 1e-9:
            # 理論上不會發生:已測量的 qubit 必定與其他系統分離
            raise Conflict("內部錯誤:已測量的 qubit 未與其他系統分離")
        k = len(idx)
        out = np.tensordot(phi.reshape((2,) * k), psi, axes=0)
        out = np.moveaxis(out, list(range(k)), idx)
        return out.reshape(2**n)

