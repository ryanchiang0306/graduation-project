"""協定 A:cluster_dual_chain。import 時註冊 cluster4 資源(契約 §1.6)。"""
from __future__ import annotations

import numpy as np

from core.qmath import basis_state
from core.substrate.resources import REGISTRY, ResourceSpec

from .protocol import RESOURCE, ClusterDualChain, r_map


def _build_cluster4() -> np.ndarray:
    # |C⟩ = ½(|0000⟩+|0110⟩+|1001⟩−|1111⟩),順序 qA1,qA2,qB1,qB2(論文 Eq.1)
    return 0.5 * (
        basis_state([0, 0, 0, 0])
        + basis_state([0, 1, 1, 0])
        + basis_state([1, 0, 0, 1])
        - basis_state([1, 1, 1, 1])
    )


if RESOURCE not in REGISTRY.names():
    REGISTRY.register(ResourceSpec(
        name=RESOURCE,
        qubit_names=("a1", "a2", "b1", "b2"),
        alice_qubits=("a1", "a2"),
        bob_qubits=("b1", "b2"),
        build=_build_cluster4,
        description="四量子位元 cluster state",
    ))

PROTOCOL = ClusterDualChain

__all__ = ["PROTOCOL", "ClusterDualChain", "r_map"]
