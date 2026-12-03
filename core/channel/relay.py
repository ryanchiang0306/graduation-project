"""Channel 核心:量子封包轉送 + Eve 介入(契約 §2、§4)。

不碰 HTTP / WebSocket;server.py 與單機模擬共用這一層。

轉送一個封包的流程:
1. PacketGuard 檢查(違規 → ContractViolation,run 要中止)
2. 問 Eve(tap.offer),等決定或逾時
3. 依決定:放行 / 測量並重送(measure → prepare)/ 丟棄
4. 放行或重送後,把 Bob 側 handle 的保管權交給 Bob
"""
from __future__ import annotations

import secrets
from dataclasses import dataclass

import numpy as np

from core.qmath import DTYPE, kron
from core.substrate.client import SubstrateClient
from core.substrate.resources import Registry

from .events import EventHub
from .packet import ContractViolation, PacketGuard, QPacket
from .tap import Decision, EveTap

_KET = {
    ("Z", 0): np.array([1, 0], dtype=DTYPE),
    ("Z", 1): np.array([0, 1], dtype=DTYPE),
    ("X", 0): np.array([1, 1], dtype=DTYPE) / np.sqrt(2),
    ("X", 1): np.array([1, -1], dtype=DTYPE) / np.sqrt(2),
}


def eigenstate(basis: str, bits: tuple[int, ...]) -> np.ndarray:
    return kron(*[_KET[(basis, b)] for b in bits])


@dataclass(frozen=True)
class TransmitResult:
    packet: QPacket | None          # None = 被 Eve 丟棄
    decision: Decision
    outcome: tuple[int, ...] | None


class ChannelCore:
    def __init__(
        self,
        substrate: SubstrateClient,
        registry: Registry,
        hub: EventHub,
        tap: EveTap,
    ) -> None:
        if substrate.role != "channel":
            raise ValueError("ChannelCore 必須用 channel 角色的 Substrate client")
        self._sub = substrate
        self._registry = registry
        self.hub = hub
        self.tap = tap
        self._guard: PacketGuard | None = None

    def begin_run(self, run_id: str, protocol: str, resource: str, rounds_n: int) -> None:
        self._guard = PacketGuard(self._registry, run_id, protocol, resource, rounds_n)
        self._sub.use_run(run_id)
        self.hub.begin_run(run_id, protocol)
        self.tap.reset_for_new_run()

    @property
    def run_id(self) -> str | None:
        return self._guard.run_id if self._guard else None

    def transmit(self, packet: QPacket) -> TransmitResult:
        if self._guard is None:
            raise ContractViolation("Channel 沒有 active run")
        self._guard.check(packet)

        hs = list(packet.handles)
        d = self.tap.offer(packet.run_id, packet.round, len(hs))
        outcome: tuple[int, ...] | None = None

        if d.action == "measure_resend":
            assert d.basis is not None and d.resend is not None
            m = self._sub.measure(hs, d.basis)
            outcome = m.outcome
            bits = outcome if d.resend == "as_measured" else tuple(
                secrets.randbelow(2) for _ in hs)
            self._sub.prepare(hs, eigenstate(d.basis, bits))

        self.hub.publish(
            "packet.tapped", "eve", packet.round,
            {"action": d.action, "basis": d.basis, "outcome": outcome, "resend": d.resend,
             "by_control": d.by_control, "extra": {}},
            private_fields={"outcome"},
        )
        if d.action != "pass" or d.by_control:
            self.tap.broadcast(_tap_result(packet, d, outcome))

        if d.action == "block":
            return TransmitResult(None, d, None)
        self._sub.handoff(hs, "bob")
        return TransmitResult(packet, d, outcome)


def _tap_result(p: QPacket, d: Decision, outcome: tuple[int, ...] | None) -> dict:
    if d.action == "measure_resend":
        note = f"已用 {d.basis} 基底測量並重送;測試階段將統計錯誤率。"
    elif d.action == "block":
        note = "封包已丟棄;雙方輪次將對不上。"
    else:
        note = "已放行,沒有動封包。"
    return {
        "v": 1, "type": "tap.result", "run_id": p.run_id, "round": p.round,
        "outcome": list(outcome) if outcome is not None else None,
        "eve_guess_correct": None, "note": note,
    }
