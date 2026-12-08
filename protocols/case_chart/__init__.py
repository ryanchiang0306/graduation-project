"""協定 B:case_chart(案例表協定)。import 時註冊 cluster4_case 資源(契約 §1.6)。"""
from __future__ import annotations

import numpy as np

from core.qmath import basis_state
from core.substrate.resources import REGISTRY, ResourceSpec

from .protocol import ALICE_GATE, BELL, RESOURCE, CaseChart, bob_gate, decode_bits


def _build_cluster4_case() -> np.ndarray:
    # |C⟩ = ½(|0000⟩+|0110⟩+|1001⟩−|1111⟩),順序 S1,S2,S3,S4(報告 §3.1.1、§3.3.3)
    return 0.5 * (
        basis_state([0, 0, 0, 0])
        + basis_state([0, 1, 1, 0])
        + basis_state([1, 0, 0, 1])
        - basis_state([1, 1, 1, 1])
    )


if RESOURCE not in REGISTRY.names():
    REGISTRY.register(ResourceSpec(
        name=RESOURCE,
        qubit_names=("s1", "s2", "s3", "s4"),
        alice_qubits=("s3", "s4"),
        bob_qubits=("s1", "s2"),
        build=_build_cluster4_case,
        description="四量子位元 cluster state(S1、S2 送 Bob)",
    ))

PROTOCOL = CaseChart

__all__ = ["ALICE_GATE", "BELL", "PROTOCOL", "CaseChart", "bob_gate", "decode_bits"]
