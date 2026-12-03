"""量子封包與 Channel 端的執行時檢查(契約 §2)。

PacketGuard 在 Channel 轉送前檢查每個封包;違規就拋 ContractViolation,
呼叫端要中止整個 run(reason = contract_violation)。
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np

from core.qmath import matrix_from_json, matrix_to_json
from core.substrate.resources import Registry


class ContractViolation(Exception):
    """程式違反契約。整個 run 要中止。"""


@dataclass(frozen=True)
class QPacket:
    run_id: str
    protocol: str
    resource: str
    round: int
    handles: tuple[str, ...]
    gates_applied: tuple[dict, ...]
    public_rho: dict
    ts_ns: str

    def to_json(self) -> dict[str, Any]:
        return {
            "v": 1,
            "type": "qpacket",
            "run_id": self.run_id,
            "protocol": self.protocol,
            "resource": self.resource,
            "round": self.round,
            "handles": list(self.handles),
            "gates_applied": [dict(g) for g in self.gates_applied],
            "public_rho": self.public_rho,
            "ts_ns": self.ts_ns,
        }

    @classmethod
    def from_json(cls, obj: Any) -> QPacket:
        if not isinstance(obj, dict) or obj.get("v") != 1 or obj.get("type") != "qpacket":
            raise ContractViolation("不是 v1 qpacket")
        try:
            r = obj["round"]
            if not isinstance(r, int) or isinstance(r, bool):
                raise ContractViolation("round 必須是整數")
            handles = obj["handles"]
            gates = obj["gates_applied"]
            if not isinstance(handles, list) or not all(isinstance(h, str) for h in handles):
                raise ContractViolation("handles 必須是字串陣列")
            if not isinstance(gates, list) or not all(isinstance(g, dict) for g in gates):
                raise ContractViolation("gates_applied 必須是 GateRef 陣列")
            return cls(
                run_id=str(obj["run_id"]),
                protocol=str(obj["protocol"]),
                resource=str(obj["resource"]),
                round=r,
                handles=tuple(handles),
                gates_applied=tuple(gates),
                public_rho=obj["public_rho"],
                ts_ns=str(obj["ts_ns"]),
            )
        except KeyError as e:
            raise ContractViolation(f"封包缺欄位 {e.args[0]}") from None


def bob_handles(registry: Registry, resource: str, round_: int) -> tuple[str, ...]:
    spec = registry.get(resource)
    return tuple(f"q{round_}.{n}" for n in spec.bob_qubits)


def public_rho_json(registry: Registry, resource: str) -> dict:
    return matrix_to_json(registry.public_bob_rho(resource))


class PacketGuard:
    """一個 run 的封包檢查器。新 run 就換一個新的。"""

    def __init__(
        self,
        registry: Registry,
        run_id: str,
        protocol: str,
        resource: str,
        rounds_n: int,
    ) -> None:
        try:
            registry.get(resource)
        except KeyError:
            raise ContractViolation(f"未註冊的資源:{resource!r}") from None
        self._registry = registry
        self.run_id = run_id
        self.protocol = protocol
        self.resource = resource
        self.rounds_n = rounds_n
        self._seen: set[int] = set()

    def check(self, p: QPacket) -> None:
        if p.run_id != self.run_id:
            raise ContractViolation(f"封包 run_id 不是 active run:{p.run_id!r}")
        if p.protocol != self.protocol:
            raise ContractViolation(f"封包 protocol 不符:{p.protocol!r}")
        if p.resource != self.resource:
            raise ContractViolation(f"封包資源與本 run 不符:{p.resource!r}")
        if not 1 <= p.round <= self.rounds_n:
            raise ContractViolation(f"round 超出範圍 1..{self.rounds_n}:{p.round}")
        if p.round in self._seen:
            raise ContractViolation(f"重複輪次:{p.round}")

        allowed = set(bob_handles(self._registry, p.resource, p.round))
        sent = list(p.handles)
        if len(set(sent)) != len(sent):
            raise ContractViolation(f"封包 handles 重複:{sent}")
        leak = set(sent) - allowed
        if leak:
            raise ContractViolation(f"封包含非 Bob 側 handle:{sorted(leak)}")
        missing = allowed - set(sent)
        if missing:
            raise ContractViolation(f"封包缺少 Bob 側 handle:{sorted(missing)}")

        for g in p.gates_applied:
            if set(g) != {"label", "matrix"} or not isinstance(g["label"], str):
                raise ContractViolation("gates_applied 元素必須是 {label, matrix}")
            if g["matrix"] is not None:
                raise ContractViolation("gates_applied 只能列公開的資源製備(matrix 必須為 null)")

        try:
            rho = matrix_from_json(p.public_rho)
        except ValueError as e:
            raise ContractViolation(f"public_rho 格式錯誤:{e}") from None
        if not np.allclose(rho, self._registry.public_bob_rho(p.resource), atol=1e-12, rtol=0):
            raise ContractViolation("public_rho 與公開資源的初始約化態不符")

        self._seen.add(p.round)
