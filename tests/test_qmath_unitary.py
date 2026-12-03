import numpy as np
import pytest

from core.qmath import I2, H, X, Y, Z, is_unitary, kron


@pytest.mark.parametrize("g", [I2, X, Y, Z, H], ids=["I", "X", "Y", "Z", "H"])
def test_single_qubit_gates_are_unitary(g):
    assert is_unitary(g)


def test_bob_gates_are_unitary():
    # 協定 A 的 Bob 閘:s=0 → H⊗I,s=1 → I⊗H
    assert is_unitary(kron(H, I2))
    assert is_unitary(kron(I2, H))


def test_h_is_self_inverse():
    assert np.allclose(H @ H, I2)


def test_rejects_non_unitary():
    assert not is_unitary(np.array([[1, 1], [0, 1]]))
    assert not is_unitary(2 * I2)


def test_rejects_non_square_and_non_power_of_two():
    assert not is_unitary(np.ones((2, 3)))
    assert not is_unitary(np.eye(3))


def test_rejects_non_finite():
    assert not is_unitary(np.array([[np.nan, 0], [0, 1]]))
    assert not is_unitary(np.array([[np.inf, 0], [0, 1]]))


def test_contract_h_literal_passes():
    # 契約 §1.2 範例用的完整精度 1/√2
    s = 0.7071067811865476
    assert is_unitary(np.array([[s, s], [s, -s]]))


def test_rounded_h_rejected_by_default_tolerance():
    # 契約範例的 0.7071 只是示意;真的送 4 位小數會被擋
    assert not is_unitary(np.array([[0.7071, 0.7071], [0.7071, -0.7071]]))
