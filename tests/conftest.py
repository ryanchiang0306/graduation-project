"""Substrate 測試共用的資源與 client。

資源註冊在測試自己的 Registry,不碰全域 REGISTRY,也不 import 任何協定。
"""
from __future__ import annotations

import numpy as np
import pytest
from fastapi.testclient import TestClient

from core.qmath import basis_state
from core.substrate import Registry, ResourceSpec, Substrate
from core.substrate.app import create_app

RUN = "r-20261203T060000Z-a1b2c3"
RUN2 = "r-20261203T060100Z-d4e5f6"
TOKENS = {"alice": "tok-alice", "bob": "tok-bob", "channel": "tok-channel", "ui": "tok-ui"}


def cluster4_vec() -> np.ndarray:
    # |C⟩ = ½(|0000⟩+|0110⟩+|1001⟩−|1111⟩),順序 qA1,qA2,qB1,qB2
    return 0.5 * (
        basis_state([0, 0, 0, 0])
        + basis_state([0, 1, 1, 0])
        + basis_state([1, 0, 0, 1])
        - basis_state([1, 1, 1, 1])
    )


CLUSTER4 = ResourceSpec(
    name="cluster4",
    qubit_names=("a1", "a2", "b1", "b2"),
    alice_qubits=("a1", "a2"),
    bob_qubits=("b1", "b2"),
    build=cluster4_vec,
    description="四量子位元 cluster state",
)

ZERO1 = ResourceSpec(
    name="zero1",
    qubit_names=("b1",),
    alice_qubits=(),
    bob_qubits=("b1",),
    build=lambda: basis_state([0]),
    description="單顆 |0⟩(測試用)",
)


@pytest.fixture
def registry() -> Registry:
    r = Registry()
    r.register(CLUSTER4)
    r.register(ZERO1)
    return r


@pytest.fixture
def sub(registry: Registry) -> Substrate:
    s = Substrate(registry, rng=np.random.default_rng(1234))
    s.start_run("alice", RUN)
    return s


@pytest.fixture
def client(sub: Substrate) -> TestClient:
    return TestClient(create_app(sub, TOKENS))


def auth(role: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {TOKENS[role]}"}


def post(client: TestClient, role: str | None, path: str, **body):
    headers = auth(role) if role else {}
    return client.post(path, json={"v": 1, "run_id": RUN, **body}, headers=headers)
