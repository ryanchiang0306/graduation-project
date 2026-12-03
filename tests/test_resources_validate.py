"""契約 §1.6:資源註冊的 5 條驗證都要擋下來。"""
from dataclasses import replace

import numpy as np
import pytest

from core.qmath import basis_state
from core.substrate import Registry, ResourceError, Substrate
from tests.conftest import CLUSTER4, RUN


def reg_with(spec):
    r = Registry()
    r.register(spec)
    return r


def test_valid_resource_registers_and_exposes_initial_bob_rho():
    r = reg_with(CLUSTER4)
    assert r.get("cluster4") is CLUSTER4
    assert np.allclose(r.public_bob_rho("cluster4"), np.eye(4) / 4)


def test_public_rho_is_read_only():
    rho = reg_with(CLUSTER4).public_bob_rho("cluster4")
    with pytest.raises(ValueError):
        rho[0, 0] = 1


# ---- 規則 1:一維有限向量、長度 2^n、名稱不重複

@pytest.mark.parametrize(
    "build",
    [
        lambda: basis_state([0, 0, 0]),                          # 長度 8 ≠ 16
        lambda: np.eye(4, dtype=np.complex128),                  # 不是一維
        lambda: np.full(16, np.nan, dtype=np.complex128),        # 非有限
        lambda: [1, 0],                                          # 不是 ndarray
    ],
    ids=["wrong-length", "not-1d", "nan", "not-ndarray"],
)
def test_rule1_vector_shape(build):
    with pytest.raises(ResourceError):
        reg_with(replace(CLUSTER4, build=build))


@pytest.mark.parametrize(
    "field, value",
    [
        ("qubit_names", ("a1", "a1", "b1", "b2")),
        ("alice_qubits", ("a1", "a1")),
        ("bob_qubits", ("b1", "b1")),
    ],
)
def test_rule1_duplicate_names(field, value):
    with pytest.raises(ResourceError):
        reg_with(replace(CLUSTER4, **{field: value}))


# ---- 規則 2:‖ψ‖ = 1

def test_rule2_not_normalized():
    with pytest.raises(ResourceError):
        reg_with(replace(CLUSTER4, build=lambda: 2 * basis_state([0, 0, 0, 0])))


def test_rule2_tolerance_is_tight():
    v = basis_state([0, 0, 0, 0]) * (1 + 1e-9)
    with pytest.raises(ResourceError):
        reg_with(replace(CLUSTER4, build=lambda: v))


# ---- 規則 3:dtype complex128

@pytest.mark.parametrize("dtype", [np.complex64, np.float64])
def test_rule3_dtype(dtype):
    v = np.zeros(16, dtype=dtype)
    v[0] = 1
    with pytest.raises(ResourceError):
        reg_with(replace(CLUSTER4, build=lambda: v))


# ---- 規則 4:兩側互斥且聯集 = 全部

def test_rule4_overlap():
    with pytest.raises(ResourceError):
        reg_with(replace(CLUSTER4, alice_qubits=("a1", "a2", "b1")))


def test_rule4_union_missing():
    with pytest.raises(ResourceError):
        reg_with(replace(CLUSTER4, alice_qubits=("a1",)))


# ---- 規則 5:不准覆寫

def test_rule5_no_overwrite():
    r = reg_with(CLUSTER4)
    with pytest.raises(ResourceError):
        r.register(replace(CLUSTER4, description="別人的版本"))
    assert r.get("cluster4") is CLUSTER4


# ---- 其他

@pytest.mark.parametrize("name", ["Cluster4", "4cluster", "cluster-4", ""])
def test_name_must_be_snake_case(name):
    with pytest.raises(ResourceError):
        reg_with(replace(CLUSTER4, name=name))


def test_build_is_revalidated_on_every_alloc():
    calls = {"n": 0}

    def flaky():
        calls["n"] += 1
        return CLUSTER4.build() if calls["n"] == 1 else 2 * CLUSTER4.build()

    s = Substrate(reg_with(replace(CLUSTER4, build=flaky)))
    s.start_run("alice", RUN)
    with pytest.raises(ResourceError):
        s.alloc("alice", RUN, 1, "cluster4")


def test_alloc_gets_independent_copy():
    shared = CLUSTER4.build()
    s = Substrate(reg_with(replace(CLUSTER4, build=lambda: shared)))
    s.start_run("alice", RUN)
    s.alloc("alice", RUN, 1, "cluster4")
    s.measure("alice", RUN, ["q1.a1"], "Z")
    assert np.allclose(shared, CLUSTER4.build())
