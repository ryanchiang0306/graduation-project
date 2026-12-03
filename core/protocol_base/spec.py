"""ProtocolSpec(契約 §6)。每個協定宣告一份,UI 的 run.started 事件直接用。"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Literal


@dataclass(frozen=True)
class ProtocolSpec:
    id: str                          # "cluster_dual_chain"
    display_name_zh: str
    display_name_en: str
    quantum_resource: str            # "cluster4"
    qubits_prepared_per_round: int
    qubits_sent_per_round: int
    bits_per_round: int
    lightweight_party: Literal["alice", "bob"]
    chains: tuple[str, ...]          # ("KEY", "CHECK")
    reference: str                   # 論文出處

    def to_event(self) -> dict:
        return {
            "id": self.id,
            "display_name_zh": self.display_name_zh,
            "display_name_en": self.display_name_en,
            "quantum_resource": self.quantum_resource,
            "qubits_prepared_per_round": self.qubits_prepared_per_round,
            "qubits_sent_per_round": self.qubits_sent_per_round,
            "bits_per_round": self.bits_per_round,
            "lightweight_party": self.lightweight_party,
            "chains": list(self.chains),
        }
