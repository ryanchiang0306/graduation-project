import numpy as np
import pytest

from core.qmath import (
    I2,
    H,
    apply_gate,
    basis_state,
    is_normalized,
    kron,
    measure,
    probabilities,
)


def cluster4():
    return 0.5 * (
        basis_state([0, 0, 0, 0])
        + basis_state([0, 1, 1, 0])
        + basis_state([1, 0, 0, 1])
        - basis_state([1, 1, 1, 1])
    )


def plus():
    return np.array([1, 1], dtype=complex) / np.sqrt(2)


def test_probabilities_sum_to_one():
    rng = np.random.default_rng(1)
    psi = rng.normal(size=16) + 1j * rng.normal(size=16)
    psi /= np.linalg.norm(psi)
    for t in ([0], [1, 3], [3, 0, 2], [0, 1, 2, 3]):
        assert probabilities(psi, t).sum() == pytest.approx(1.0)


def test_cluster_bob_z_outcomes_uniform():
    p = probabilities(cluster4(), [2, 3])
    assert np.allclose(p, [0.25] * 4)


def test_post_state_normalized_and_repeat_gives_same_outcome():
    rng = np.random.default_rng(2)
    for basis in ("Z", "X"):
        for _ in range(20):
            r1 = measure(cluster4(), [2, 3], basis, rng)
            assert is_normalized(r1.state)
            r2 = measure(r1.state, [2, 3], basis, rng)
            assert r2.outcome == r1.outcome
            assert r2.probability == pytest.approx(1.0)


def test_collapsed_states_of_different_outcomes_are_orthogonal():
    # 對 Bob 側的四種結果,塌縮後的態兩兩正交
    rng = np.random.default_rng(3)
    seen = {}
    while len(seen) < 4:
        r = measure(cluster4(), [2, 3], "Z", rng)
        seen[r.outcome] = r.state
    states = list(seen.values())
    for i in range(4):
        for j in range(i + 1, 4):
            assert abs(np.vdot(states[i], states[j])) < 1e-12


def test_measuring_bob_collapses_alice_correlation():
    # Bob 量到 (b1,b2) 後,Alice 側的 Z 結果被確定(cluster 的關聯)
    rng = np.random.default_rng(4)
    expected = {(0, 0): (0, 0), (1, 0): (0, 1), (0, 1): (1, 0), (1, 1): (1, 1)}
    for _ in range(20):
        r = measure(cluster4(), [2, 3], "Z", rng)
        a = measure(r.state, [0, 1], "Z", rng)
        assert a.outcome == expected[r.outcome]
        assert a.probability == pytest.approx(1.0)


def test_x_basis_on_plus_is_deterministic():
    rng = np.random.default_rng(5)
    r = measure(plus(), [0], "X", rng)
    assert r.outcome == (0,)
    assert r.probability == pytest.approx(1.0)
    assert np.allclose(r.state, plus())


def test_x_basis_post_state_is_x_eigenstate():
    rng = np.random.default_rng(6)
    r = measure(basis_state([0]), [0], "X", rng)
    minus = np.array([1, -1], dtype=complex) / np.sqrt(2)
    assert np.allclose(r.state, plus() if r.outcome == (0,) else minus)


def test_z_measure_on_plus_is_fair():
    rng = np.random.default_rng(7)
    ones = sum(measure(plus(), [0], "Z", rng).outcome[0] for _ in range(4000))
    assert 1800 < ones < 2200


def test_outcome_order_follows_targets():
    psi = basis_state([1, 0, 0])
    assert measure(psi, [0, 1], "Z").outcome == (1, 0)
    assert measure(psi, [1, 0], "Z").outcome == (0, 1)


def test_measure_does_not_mutate_input():
    psi = cluster4()
    before = psi.copy()
    measure(psi, [0], "Z")
    assert np.array_equal(psi, before)


def test_measure_rejects_bad_basis_and_unnormalized():
    with pytest.raises(ValueError):
        measure(basis_state([0]), [0], "Y")
    with pytest.raises(ValueError):
        measure(2 * basis_state([0]), [0], "Z")


def test_bob_gate_then_measure_still_normalized():
    rng = np.random.default_rng(8)
    psi = apply_gate(cluster4(), kron(H, I2), [2, 3])
    r = measure(psi, [2, 3], "Z", rng)
    assert is_normalized(r.state)
