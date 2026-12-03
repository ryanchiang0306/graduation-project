"""measure 依 Born rule 抽樣並更新聯合態;prepare 不動其餘系統。"""
import numpy as np
import pytest

from core.qmath import I2, H, basis_state, kron
from core.substrate import Conflict, Substrate
from tests.conftest import RUN

# Bob 量到 (b1,b2) → Alice 的 Z 結果被確定(cluster 關聯)
ALICE_GIVEN_BOB = {(0, 0): (0, 0), (1, 0): (0, 1), (0, 1): (1, 0), (1, 1): (1, 1)}


def deliver(s: Substrate, r: int) -> None:
    s.handoff("alice", RUN, [f"q{r}.b1", f"q{r}.b2"], "channel")
    s.handoff("channel", RUN, [f"q{r}.b1", f"q{r}.b2"], "bob")


def test_born_rule_uniform_on_cluster_bob_side(sub):
    counts = {k: 0 for k in ALICE_GIVEN_BOB}
    n = 4000
    for r in range(n):
        sub.alloc("alice", RUN, r, "cluster4")
        deliver(sub, r)
        m = sub.measure("bob", RUN, [f"q{r}.b1", f"q{r}.b2"], "Z")
        assert m.probability == pytest.approx(0.25)
        counts[m.outcome] += 1
    for c in counts.values():
        assert 900 < c < 1100   # 期望 1000,σ ≈ 27


def test_bob_measurement_updates_joint_state(sub):
    for r in range(30):
        sub.alloc("alice", RUN, r, "cluster4")
        deliver(sub, r)
        b = sub.measure("bob", RUN, [f"q{r}.b1", f"q{r}.b2"], "Z")
        a = sub.measure("alice", RUN, [f"q{r}.a1", f"q{r}.a2"], "Z")
        assert a.outcome == ALICE_GIVEN_BOB[b.outcome]
        assert a.probability == pytest.approx(1.0)


def test_eigenstate_is_unchanged_by_measurement(sub):
    sub.alloc("alice", RUN, 0, "zero1")
    for _ in range(5):
        m = sub.measure("alice", RUN, ["q0.b1"], "Z")
        assert m.outcome == (0,)
        assert m.probability == pytest.approx(1.0)


def test_same_basis_repeat_is_consistent(sub):
    sub.alloc("alice", RUN, 0, "cluster4")
    first = sub.measure("alice", RUN, ["q0.b1", "q0.b2"], "X")
    for _ in range(3):
        again = sub.measure("alice", RUN, ["q0.b1", "q0.b2"], "X")
        assert again.outcome == first.outcome
        assert again.probability == pytest.approx(1.0)


def test_changing_basis_randomizes(sub):
    ones = 0
    for r in range(2000):
        sub.alloc("alice", RUN, r, "zero1")
        sub.measure("alice", RUN, [f"q{r}.b1"], "Z")      # 確定是 |0⟩
        m = sub.measure("alice", RUN, [f"q{r}.b1"], "X")  # 換基底 → 50/50
        assert m.probability == pytest.approx(0.5)
        ones += m.outcome[0]
    assert 900 < ones < 1100


def test_gate_after_measure_changes_outcome_deterministically(sub):
    sub.alloc("alice", RUN, 0, "zero1")
    x = sub.measure("alice", RUN, ["q0.b1"], "X")   # |+⟩ 或 |−⟩
    sub.gate("alice", RUN, ["q0.b1"], H)            # → |0⟩ 或 |1⟩
    z = sub.measure("alice", RUN, ["q0.b1"], "Z")
    assert z.outcome == x.outcome
    assert z.probability == pytest.approx(1.0)


def test_bob_gate_follows_handle_order(sub):
    # gate 的張量順序照 handles 順序:[b2,b1] + H⊗I = H 作用在 b2
    sub.alloc("alice", RUN, 0, "cluster4")
    deliver(sub, 0)
    sub.gate("bob", RUN, ["q0.b2", "q0.b1"], kron(H, I2))
    a = sub.measure("alice", RUN, ["q0.a1", "q0.a2"], "Z")
    b1 = sub.measure("bob", RUN, ["q0.b1"], "Z")
    # 沒被 H 的 b1 仍與 Alice 完全相關:b1 = a2
    assert b1.outcome[0] == a.outcome[1]
    assert b1.probability == pytest.approx(1.0)


# ---- prepare(Eve 重送)

def eve_intercept(s: Substrate, r: int, basis: str):
    hs = [f"q{r}.b1", f"q{r}.b2"]
    s.handoff("alice", RUN, hs, "channel")
    return s.measure("channel", RUN, hs, basis)


def test_prepare_keeps_alice_conditional_state(sub):
    for r in range(30):
        sub.alloc("alice", RUN, r, "cluster4")
        eve = eve_intercept(sub, r, "Z")
        sub.prepare("channel", RUN, [f"q{r}.b1", f"q{r}.b2"], basis_state([1, 1]))
        sub.handoff("channel", RUN, [f"q{r}.b1", f"q{r}.b2"], "bob")
        b = sub.measure("bob", RUN, [f"q{r}.b1", f"q{r}.b2"], "Z")
        a = sub.measure("alice", RUN, [f"q{r}.a1", f"q{r}.a2"], "Z")
        assert b.outcome == (1, 1)                      # Bob 拿到 Eve 重送的態
        assert a.outcome == ALICE_GIVEN_BOB[eve.outcome]  # Alice 仍由 Eve 的結果決定


def test_prepare_after_x_measurement(sub):
    sub.alloc("alice", RUN, 0, "cluster4")
    eve_intercept(sub, 0, "X")
    plus = np.array([1, 1], dtype=complex) / np.sqrt(2)
    sub.prepare("channel", RUN, ["q0.b1", "q0.b2"], kron(plus, plus))
    sub.handoff("channel", RUN, ["q0.b1", "q0.b2"], "bob")
    m = sub.measure("bob", RUN, ["q0.b1", "q0.b2"], "X")
    assert m.outcome == (0, 0)
    assert m.probability == pytest.approx(1.0)


def test_prepare_rejects_unmeasured(sub):
    sub.alloc("alice", RUN, 0, "cluster4")
    sub.handoff("alice", RUN, ["q0.b1", "q0.b2"], "channel")
    with pytest.raises(Conflict):
        sub.prepare("channel", RUN, ["q0.b1", "q0.b2"], basis_state([0, 0]))


def test_prepare_rejects_partially_measured(sub):
    sub.alloc("alice", RUN, 0, "cluster4")
    sub.handoff("alice", RUN, ["q0.b1", "q0.b2"], "channel")
    sub.measure("channel", RUN, ["q0.b1"], "Z")
    with pytest.raises(Conflict):
        sub.prepare("channel", RUN, ["q0.b1", "q0.b2"], basis_state([0, 0]))


def test_prepare_rejects_after_gate(sub):
    sub.alloc("alice", RUN, 0, "cluster4")
    eve_intercept(sub, 0, "Z")
    sub.gate("channel", RUN, ["q0.b1", "q0.b2"], kron(H, I2))
    with pytest.raises(Conflict):
        sub.prepare("channel", RUN, ["q0.b1", "q0.b2"], basis_state([0, 0]))
