import numpy as np
import pytest

from core.qmath import (
    I2,
    H,
    X,
    Z,
    apply_gate,
    basis_state,
    is_density_matrix,
    kron,
    matrix_from_json,
    matrix_to_json,
    purity,
    reduced_density,
)


def cluster4():
    # |C⟩ = ½(|0000⟩+|0110⟩+|1001⟩−|1111⟩),順序 qA1,qA2,qB1,qB2
    return 0.5 * (
        basis_state([0, 0, 0, 0])
        + basis_state([0, 1, 1, 0])
        + basis_state([1, 0, 0, 1])
        - basis_state([1, 1, 1, 1])
    )


def test_basis_state_index_is_big_endian():
    v = basis_state([0, 1, 1, 0])
    assert v.shape == (16,)
    assert v[0b0110] == 1
    assert np.count_nonzero(v) == 1


def test_kron_order():
    assert np.allclose(kron(basis_state([1]), basis_state([0])), basis_state([1, 0]))
    assert kron(H, I2, X).shape == (8, 8)


def test_apply_gate_matches_full_kron():
    rng = np.random.default_rng(0)
    psi = rng.normal(size=8) + 1j * rng.normal(size=8)
    psi /= np.linalg.norm(psi)
    full = kron(I2, H, X) @ psi
    assert np.allclose(apply_gate(psi, kron(H, X), [1, 2]), full)


def test_apply_gate_target_order_matters():
    # targets=[2,0] 代表 u 的第一個因子作用在 qubit 2
    psi = basis_state([0, 0, 0])
    out = apply_gate(psi, kron(X, I2), [2, 0])
    assert np.allclose(out, basis_state([0, 0, 1]))


def test_apply_gate_non_adjacent_two_qubit():
    # CNOT 控制 q0、目標 q2,中間隔一顆
    cnot = np.array([[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 0, 1], [0, 0, 1, 0]])
    out = apply_gate(basis_state([1, 0, 0]), cnot, [0, 2])
    assert np.allclose(out, basis_state([1, 0, 1]))


def test_apply_gate_does_not_mutate_input():
    psi = basis_state([0, 0])
    before = psi.copy()
    apply_gate(psi, X, [0])
    assert np.array_equal(psi, before)


@pytest.mark.parametrize(
    "u, targets",
    [
        (X, []),            # 空
        (X, [5]),           # 超出範圍
        (kron(X, X), [0, 0]),  # 重複
        (kron(X, X), [0]),  # 維度不符
        (np.array([[1, 1], [0, 1]]), [0]),  # 非么正
    ],
)
def test_apply_gate_rejects_bad_input(u, targets):
    with pytest.raises(ValueError):
        apply_gate(basis_state([0, 0]), u, targets)


def test_cluster_state_bob_side_is_maximally_mixed():
    # 論文 Eq.(16):ρ_B = I/4
    rho_b = reduced_density(cluster4(), [2, 3])
    assert np.allclose(rho_b, np.eye(4) / 4)
    assert is_density_matrix(rho_b)
    assert purity(rho_b) == pytest.approx(0.25)


def test_full_reduced_density_of_pure_state_is_pure():
    rho = reduced_density(cluster4(), [0, 1, 2, 3])
    assert purity(rho) == pytest.approx(1.0)


def test_reduced_density_unchanged_by_local_gate_on_other_side():
    # Bob 在自己那側套閘,Alice 側的 ρ 不變(無訊號傳遞)
    psi = cluster4()
    after = apply_gate(psi, kron(H, I2), [2, 3])
    assert np.allclose(reduced_density(psi, [0, 1]), reduced_density(after, [0, 1]))


def test_matrix_json_roundtrip():
    m = kron(H, Z) * np.exp(1j * 0.3)
    obj = matrix_to_json(m)
    assert obj["dim"] == 4
    assert obj["data"][0][0] == [pytest.approx(m[0, 0].real), pytest.approx(m[0, 0].imag)]
    assert np.allclose(matrix_from_json(obj), m)


@pytest.mark.parametrize(
    "obj",
    [
        {"dim": 2},
        {"dim": 2, "data": [[[1, 0], [0, 0]]]},
        {"dim": 2, "data": [[[1, 0], [0, 0]], [[0, 0], "1"]]},
        {"dim": 2, "data": [[[1, 0], [0, 0]], [[0, 0], [True, 0]]]},
        {"dim": True, "data": [[[1, 0]]]},
        {"dim": 1, "data": [[[float("nan"), 0]]]},
        {"dim": 1, "data": [[[0, float("inf")]]]},
    ],
)
def test_matrix_from_json_rejects_malformed(obj):
    with pytest.raises(ValueError):
        matrix_from_json(obj)
