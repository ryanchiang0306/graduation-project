"""偏跡與密度矩陣:trace、正半定、協定 A 初始分割的 ρ_B = I₄/4。"""
import numpy as np
import pytest

from core.qmath import I2, H, apply_gate, basis_state, is_density_matrix, kron, purity, reduced_density


def cluster4():
    # |C⟩ = ½(|0000⟩+|0110⟩+|1001⟩−|1111⟩),順序 qA1,qA2,qB1,qB2
    return 0.5 * (
        basis_state([0, 0, 0, 0])
        + basis_state([0, 1, 1, 0])
        + basis_state([1, 0, 0, 1])
        - basis_state([1, 1, 1, 1])
    )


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


def test_reduced_density_is_valid_for_random_state():
    rng = np.random.default_rng(9)
    psi = rng.normal(size=16) + 1j * rng.normal(size=16)
    psi /= np.linalg.norm(psi)
    for keep in ([0], [1, 3], [3, 1], [0, 1, 2]):
        rho = reduced_density(psi, keep)
        assert is_density_matrix(rho)
        assert 1 / 2 ** len(keep) - 1e-12 <= purity(rho) <= 1 + 1e-12
