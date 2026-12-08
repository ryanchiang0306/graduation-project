"""協定 B 攔截重送(報告 §4.3.2(一))。

Eve 每輪攔下 S1、S2,逐顆測量後照結果重送。單輪不一致機率 D 與位元錯誤率 Q 用 qmath 精確算:

| Bob 操作 | Z 攔截 D / Q | X 攔截 D / Q |
|---|---|---|
| I⊗I | 0 / 0     | 3/4 / 1/2 |
| H⊗I | 1/2 / 1/4 | 1/2 / 1/4 |
| I⊗H | 1/2 / 1/4 | 1/2 / 1/4 |
| H⊗H | 3/4 / 1/2 | 0 / 0     |

Bob 四種操作等機率 → 平均 D = 7/16、Q = 1/4。報告 Eq.21 假設每個受檢粒子以 1/2 通過;
此處依實際編碼表算出的單輪通過率是 9/16,同樣隨檢查輪數指數趨近必被發現。
"""
import itertools

import pytest

from core.protocol_base import Ratio, RunParams
from core.qmath import H, apply_gate, kron, probabilities
from core.runtime.local import block_round, intercept_all, run_local
from protocols.case_chart import ALICE_GATE, CaseChart, bob_gate, decode_bits
from protocols.case_chart import _build_cluster4_case as cluster
from protocols.case_chart.protocol import OPS

EXPECT = {
    "Z": {"II": (0, 0), "HI": (1 / 2, 1 / 4), "IH": (1 / 2, 1 / 4), "HH": (3 / 4, 1 / 2)},
    "X": {"II": (3 / 4, 1 / 2), "HI": (1 / 2, 1 / 4), "IH": (1 / 2, 1 / 4), "HH": (0, 0)},
}


def after_eve(basis: str):
    """Eve 對 S1(0)、S2(1) 逐顆測量並照結果重送。回傳 [(機率, 態)],精確列舉。"""
    branches = [(1.0, cluster())]
    for q in (0, 1):
        nxt = []
        for p, psi in branches:
            v0 = apply_gate(psi, H, [q]) if basis == "X" else psi
            for bit in (0, 1):
                v = v0.reshape((2,) * 4).copy()
                sl = [slice(None)] * 4
                sl[q] = 1 - bit
                v[tuple(sl)] = 0
                v = v.reshape(16)
                pb = float((abs(v) ** 2).sum())
                if pb > 1e-15:
                    v = v / pb ** 0.5
                    nxt.append((p * pb, apply_gate(v, H, [q]) if basis == "X" else v))
        branches = nxt
    return branches


def disagreement(op: str, basis: str) -> tuple[float, float]:
    u = kron(bob_gate(op)[0], ALICE_GATE[op][0])
    d = q = 0.0
    for p, psi in after_eve(basis):
        probs = probabilities(apply_gate(psi, u, [0, 1, 2, 3]), [0, 1, 2, 3])
        for i, (m1, m2, m3, m4) in enumerate(itertools.product((0, 1), repeat=4)):
            k = decode_bits(op, m3, m4)
            errs = (k[0] ^ m1) + (k[1] ^ m2)
            d += p * probs[i] * (errs > 0)
            q += p * probs[i] * errs / 2
    return d, q


@pytest.mark.parametrize("basis", ["Z", "X"])
@pytest.mark.parametrize("op", OPS)
def test_per_case_exact(op, basis):
    d, q = disagreement(op, basis)
    assert d == pytest.approx(EXPECT[basis][op][0])
    assert q == pytest.approx(EXPECT[basis][op][1])


@pytest.mark.parametrize("basis", ["Z", "X"])
def test_average_over_bob_ops(basis):
    d = sum(disagreement(op, basis)[0] for op in OPS) / 4
    q = sum(disagreement(op, basis)[1] for op in OPS) / 4
    assert d == pytest.approx(7 / 16) and q == pytest.approx(1 / 4)


def P(n):
    return RunParams(n, 2, 1, Ratio(0, 1), Ratio(0, 1))


def test_full_run_disagreement_rate():
    r = run_local(CaseChart, P(2000), eve=intercept_all("Z"))
    assert r.alice.status == "aborted"
    bits = {who: {e["round"]: tuple(e["data"]["bits"]) for e in r.hub.history(who)
                  if e["event"] == "round.measured" and e["actor"] == who}
            for who in ("alice", "bob")}
    assert len(bits["alice"]) == len(bits["bob"]) == 2000
    d = sum(bits["alice"][i] != bits["bob"][i] for i in range(1, 2001)) / 2000
    # 期望 7/16 ≈ 0.4375;2000 輪的 3σ ≈ 0.033
    assert abs(d - 7 / 16) < 0.04


@pytest.mark.parametrize("basis, resend", [("Z", "as_measured"), ("X", "as_measured"),
                                           ("Z", "random")])
def test_intercept_always_detected(basis, resend):
    for _ in range(15):
        r = run_local(CaseChart, P(32), eve=intercept_all(basis, resend))
        assert r.alice.status == r.bob.status == "aborted"
        assert r.alice.reason in ("check_threshold_exceeded", "key_threshold_exceeded")
        assert r.alice.key is None and r.bob.key is None


def test_check_error_rate_reported():
    r = run_local(CaseChart, P(512), eve=intercept_all("Z"))
    tests = [e for e in r.hub.history("public") if e["event"] == "test.result"]
    assert tests and tests[0]["data"]["test"] == "check" and not tests[0]["data"]["passed"]
    rate = tests[0]["data"]["rate"]
    assert 0.15 < rate["num"] / rate["den"] < 0.35     # 期望 1/4


def test_block_causes_round_mismatch():
    r = run_local(CaseChart, P(16), eve=block_round(5))
    assert r.bob.reason == "round_index_mismatch"
    assert r.alice.status == "aborted"
