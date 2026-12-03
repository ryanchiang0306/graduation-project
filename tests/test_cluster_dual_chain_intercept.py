"""協定 A 攔截重送(論文 §4.2)。

固定條件:論文 2026-11-28 版;Eve 每輪攔下 Bob 的兩顆 qubit,逐顆 Z 測量後照結果重送。
- Table 3 的單輪錯誤機率用 qmath 精確計算(不靠抽樣)
- 完整流程:每輪一致機率 ≤ 1/2,且 Eq.42 偵測機率 ≥ 1 − 2^-(n_C+m_K) → 實際每次都中止
"""
import itertools

import pytest

from core.protocol_base import Ratio, RunParams
from core.qmath import apply_gate, kron, probabilities
from core.runtime.local import block_round, intercept_all, run_local
from protocols.cluster_dual_chain import ClusterDualChain, r_map
from protocols.cluster_dual_chain import _build_cluster4 as cluster4
from protocols.cluster_dual_chain.protocol import U_A, U_B

# 論文 Table 3:(s_A, s_B) → (D_ZZ, Q_ZZ, D_Z,B1, D_Z,B2)
TABLE3 = {
    (0, 0): (1 / 2, 1 / 4, 1 / 2, 0),
    (0, 1): (3 / 4, 1 / 2, 3 / 4, 3 / 4),
    (1, 0): (3 / 4, 1 / 2, 3 / 4, 3 / 4),
    (1, 1): (1 / 2, 1 / 4, 0, 1 / 2),
}


def after_eve(attacked: list[int]):
    """Eve 對 attacked 這幾顆(索引 2=qB1, 3=qB2)做 Z 測量並照結果重送。
    回傳 [(機率, 態)],精確列舉所有結果。"""
    branches = [(1.0, cluster4())]
    for q in attacked:
        nxt = []
        for p, psi in branches:
            for bit in (0, 1):
                # 投影到 q = bit;Z 測量後照結果重送 = 留在這個本徵態
                v = psi.reshape((2,) * 4).copy()
                sl = [slice(None)] * 4
                sl[q] = 1 - bit
                v[tuple(sl)] = 0
                v = v.reshape(16)
                pb = float((abs(v) ** 2).sum())
                if pb > 1e-15:
                    nxt.append((p * pb, v / pb ** 0.5))
        branches = nxt
    return branches


def disagreement(s_a: int, s_b: int, attacked: list[int]) -> tuple[float, float]:
    """回傳 (區塊不一致機率 D, 平均位元錯誤率 Q)。"""
    d = q = 0.0
    for p, psi in after_eve(attacked):
        out = apply_gate(psi, kron(U_A[s_a][0], U_B[s_b][0]), [0, 1, 2, 3])
        probs = probabilities(out, [0, 1, 2, 3])
        for i, (a1, a2, b1, b2) in enumerate(itertools.product((0, 1), repeat=4)):
            k_a = r_map(s_a, a1, a2)
            errs = (k_a[0] ^ b1) + (k_a[1] ^ b2)
            d += p * probs[i] * (errs > 0)
            q += p * probs[i] * errs / 2
    return d, q


@pytest.mark.parametrize("s_a, s_b", list(TABLE3))
def test_table3_exact(s_a, s_b):
    d_zz, q_zz, d_b1, d_b2 = TABLE3[(s_a, s_b)]
    d, q = disagreement(s_a, s_b, [2, 3])
    assert d == pytest.approx(d_zz)
    assert q == pytest.approx(q_zz)
    assert disagreement(s_a, s_b, [2])[0] == pytest.approx(d_b1)
    assert disagreement(s_a, s_b, [3])[0] == pytest.approx(d_b2)


def test_agreement_at_most_half_in_every_setting():
    for s_a, s_b in TABLE3:
        assert 1 - disagreement(s_a, s_b, [2, 3])[0] <= 0.5 + 1e-12


def P(n):
    return RunParams(n, 2, 1, Ratio(0, 1), Ratio(0, 1))


def test_full_run_per_round_agreement_at_most_half():
    r = run_local(ClusterDualChain, P(2000), eve=intercept_all("Z"))
    assert r.alice.status == "aborted"
    bits = {}
    for who in ("alice", "bob"):
        bits[who] = {e["round"]: tuple(e["data"]["bits"]) for e in r.hub.history(who)
                     if e["event"] == "round.measured" and e["actor"] == who}
    assert len(bits["alice"]) == len(bits["bob"]) == 2000
    agree = sum(bits["alice"][i] == bits["bob"][i] for i in range(1, 2001)) / 2000
    # 每輪條件一致機率 ≤ 1/2;2000 輪的 3σ ≈ 0.034
    assert agree <= 0.5 + 0.034


@pytest.mark.parametrize("basis, resend", [("Z", "as_measured"), ("X", "as_measured"),
                                           ("Z", "random")])
def test_intercept_always_detected(basis, resend):
    for _ in range(15):
        r = run_local(ClusterDualChain, P(32), eve=intercept_all(basis, resend))
        assert r.alice.status == r.bob.status == "aborted"
        assert r.alice.reason in ("check_threshold_exceeded", "key_threshold_exceeded")
        assert r.alice.key is None and r.bob.key is None


def test_check_error_rate_reported():
    r = run_local(ClusterDualChain, P(512), eve=intercept_all("Z"))
    tests = [e for e in r.hub.history("public") if e["event"] == "test.result"]
    assert tests and tests[0]["data"]["test"] == "check"
    rate = tests[0]["data"]["rate"]
    assert not tests[0]["data"]["passed"]
    # 同步時 Q=1/4,失步時 1/2;整體應明顯大於 0
    assert 0.2 < rate["num"] / rate["den"] < 0.55


def test_block_causes_round_mismatch():
    r = run_local(ClusterDualChain, P(16), eve=block_round(5))
    assert r.bob.reason == "round_index_mismatch"
    assert r.alice.status == "aborted"
