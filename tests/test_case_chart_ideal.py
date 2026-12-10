"""協定 B 理想無噪聲:表 3.1 四種情境用 qmath 精確驗證,以及完整流程雙方最終金鑰 100% 一致。"""
import itertools

import numpy as np
import pytest

from core.protocol_base import Ratio, RunParams
from core.qmath import apply_gate, kron, probabilities
from core.runtime.local import run_local
from protocols.case_chart import ALICE_GATE, BELL, CaseChart, bob_gate, decode_bits
from protocols.case_chart import _build_cluster4_case as cluster
from protocols.case_chart.protocol import OPS


def joint(op: str) -> dict[tuple[int, ...], float]:
    """Bob 對 (S1,S2) 套 op、Alice 依表 3.1 對 (S3,S4) 操作後的四位元聯合分佈。"""
    u = kron(bob_gate(op)[0], ALICE_GATE[op][0])
    p = probabilities(apply_gate(cluster(), u, [0, 1, 2, 3]), [0, 1, 2, 3])
    return {b: float(p[i]) for i, b in enumerate(itertools.product((0, 1), repeat=4)) if p[i] > 1e-12}


@pytest.mark.parametrize("op", OPS)
def test_table31_decodes_bob_exactly(op):
    dist = joint(op)
    assert len(dist) == 4 and all(p == pytest.approx(0.25) for p in dist.values())
    for m1, m2, m3, m4 in dist:
        assert decode_bits(op, m3, m4) == (m1, m2)


def test_table31_relations_as_written():
    # 報告表 3.1 右欄的關係式
    for m1, m2, m3, m4 in joint("II"):
        assert m1 == m4 and m2 == m3
    for m1, m2, m3, m4 in joint("HI"):
        assert m2 == m3 and m1 == m4 ^ m2
    for m1, m2, m3, m4 in joint("IH"):
        assert m1 == m4 and m2 == m3 ^ m1


def test_bell_labels():
    # (c3,c4) = 00/10/01/11 ↔ Φ+/Φ−/Ψ+/Ψ−(報告 §3.3.1、§3.5.3)
    r = 2 ** -0.5
    bell = {(0, 0): [r, 0, 0, r], (1, 0): [r, 0, 0, -r], (0, 1): [0, r, r, 0], (1, 1): [0, r, -r, 0]}
    for (c3, c4), v in bell.items():
        p = np.abs(BELL @ np.array(v, dtype=complex)) ** 2
        assert p[2 * c3 + c4] == pytest.approx(1.0)


def test_bob_quantum_ops_are_lightweight():
    for op in OPS:
        m, label = bob_gate(op)
        assert np.allclose(m @ m, np.eye(4)) and set(label) <= {"I", "H", "⊗"}


def P(n, mk=2, mc=1):
    return RunParams(n, mk, mc, Ratio(0, 1), Ratio(0, 1))


@pytest.mark.parametrize("n", [1024, 2048])
def test_full_run_keys_identical(n):
    r = run_local(CaseChart, P(n))
    assert r.alice.status == r.bob.status == "ok", (r.alice, r.bob)
    assert r.alice.key == r.bob.key
    assert len(r.alice.key) == r.alice.stats["final_length"] > 0
    assert r.alice.stats["check_errors"] == r.alice.stats["key_errors"] == 0


def test_every_round_decodes_to_bob_bits():
    r = run_local(CaseChart, P(256))
    bits = {who: {e["round"]: e["data"]["bits"] for e in r.hub.history(who)
                  if e["event"] == "round.measured" and e["actor"] == who}
            for who in ("alice", "bob")}
    assert len(bits["alice"]) == 256 and bits["alice"] == bits["bob"]


def test_raw_length():
    r = run_local(CaseChart, P(1024))
    pub = r.hub.history("public")
    chains = next(e["data"]["extra"]["chains"] for e in pub
                  if e["event"] == "announce.published" and e["data"]["kind"] == "announce.chains")
    n_k = chains.count("K")
    assert r.alice.stats["n_raw"] == 2 * n_k          # 不另外抽樣:KEY 輪全部留作金鑰
    assert r.alice.stats["key_samples"] == 0
    assert r.alice.stats["check_samples"] == 2 * chains.count("C")


def test_public_stream_hides_private_fields():
    r = run_local(CaseChart, P(64))
    for e in r.hub.history("public"):
        if e["event"] == "round.measured":
            d = e["data"]
            assert d["matrix"] is d["outcome"] is d["bits"] is d["chain"] is None
            assert d["extra"] == {}


def test_small_n_still_gives_matching_key():
    # 2026-12-10 拿掉安全界限:小輪數也出金鑰,長度 = raw key 長度
    r = run_local(CaseChart, P(64))
    assert r.alice.status == r.bob.status == "ok"
    assert r.alice.key == r.bob.key
    assert len(r.alice.key) == r.alice.stats["final_length"] == r.alice.stats["n_raw"] > 0


def test_insufficient_rounds():
    r = run_local(CaseChart, P(2))
    assert r.alice.reason == "insufficient_chain_rounds"
    assert r.bob.status == "aborted"


def test_no_key_sampling_step():
    """案例表不另外抽樣 KEY 回合:古典通道沒有 disclose.key_sample / test.key_result,test.result 只有 check"""
    r = run_local(CaseChart, P(64))
    assert r.alice.status == "ok" and r.alice.key == r.bob.key
    for stream in ("public", "alice", "bob"):
        ev = r.hub.history(stream)
        kinds = {e["data"]["kind"] for e in ev if e["event"] == "announce.published"}
        assert not kinds & {"disclose.key_sample", "test.key_result"}, stream
        assert {e["data"]["test"] for e in ev if e["event"] == "test.result"} <= {"check"}, stream


def test_default_check_threshold_is_quarter():
    from core.protocol_base.types import Ratio
    from core.runtime.app import params_from_env
    p = params_from_env({})
    assert p.threshold_check == Ratio(1, 4)
    assert not Ratio(1, 4).exceeds(p.threshold_check) and Ratio(13, 50).exceeds(p.threshold_check)
