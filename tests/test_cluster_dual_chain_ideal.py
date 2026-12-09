"""協定 A 理想無噪聲:Table 1、Table 2,以及完整流程雙方最終金鑰 100% 一致。"""
import itertools
import math

import numpy as np
import pytest

from core.protocol_base import Ratio, RunParams
from core.qmath import apply_gate, kron, probabilities
from core.runtime.local import run_local
from protocols.cluster_dual_chain import ClusterDualChain, r_map
from protocols.cluster_dual_chain import _build_cluster4 as cluster4
from protocols.cluster_dual_chain.protocol import U_A, U_B

# 論文 Table 1:(s, MR_A) → (MR_B, K, next s)
TABLE1 = {
    (0, (0, 0)): ((0, 0), (0, 0), 0),
    (0, (0, 1)): ((1, 0), (1, 0), 1),
    (0, (1, 0)): ((1, 1), (1, 1), 0),
    (0, (1, 1)): ((0, 1), (0, 1), 1),
    (1, (0, 0)): ((0, 0), (0, 0), 0),
    (1, (0, 1)): ((1, 1), (1, 1), 0),
    (1, (1, 0)): ((0, 1), (0, 1), 1),
    (1, (1, 1)): ((1, 0), (1, 0), 1),
}


def joint_distribution(s_a: int, s_b: int) -> dict[tuple[int, ...], float]:
    psi = apply_gate(cluster4(), kron(U_A[s_a][0], U_B[s_b][0]), [0, 1, 2, 3])
    p = probabilities(psi, [0, 1, 2, 3])
    return {bits: float(p[i]) for i, bits in enumerate(itertools.product((0, 1), repeat=4))
            if p[i] > 1e-12}


@pytest.mark.parametrize("s", [0, 1])
def test_table1_synchronized(s):
    dist = joint_distribution(s, s)
    assert len(dist) == 4
    for (a1, a2, b1, b2), p in dist.items():
        assert p == pytest.approx(0.25)
        mr_b, k, nxt = TABLE1[(s, (a1, a2))]
        assert (b1, b2) == mr_b
        assert r_map(s, a1, a2) == k == (b1, b2)
        assert k[0] ^ k[1] == nxt


@pytest.mark.parametrize("s_a, s_b", [(0, 1), (1, 0)])
def test_mismatched_settings_uniform(s_a, s_b):
    dist = joint_distribution(s_a, s_b)
    assert len(dist) == 16 and all(p == pytest.approx(1 / 16) for p in dist.values())


def test_table2_example():
    # s1 = 0,Alice 依序測到 01, 01, 11, 00 → K = 10, 11, 01, 00(Eq.23)
    s, out = 0, []
    for a in [(0, 1), (0, 1), (1, 1), (0, 0)]:
        k = r_map(s, *a)
        out.append(k)
        s = k[0] ^ k[1]
    assert "".join(f"{x}{y}" for x, y in out) == "10110100"


def P(n, mk=2, mc=1):
    return RunParams(n, mk, mc, Ratio(0, 1), Ratio(0, 1))


@pytest.mark.parametrize("n", [1024, 2048])
def test_full_run_keys_identical(n):
    r = run_local(ClusterDualChain, P(n))
    assert r.alice.status == r.bob.status == "ok", (r.alice, r.bob)
    assert r.alice.key == r.bob.key
    assert len(r.alice.key) == r.alice.stats["final_length"] > 0
    assert r.alice.stats["check_errors"] == r.alice.stats["key_errors"] == 0


def test_repeated_runs_all_agree():
    for _ in range(3):
        r = run_local(ClusterDualChain, P(1024))
        assert r.alice.key == r.bob.key and r.alice.key


def test_raw_length_matches_eq48():
    r = run_local(ClusterDualChain, P(1024))
    pub = r.hub.history("public")
    chains = next(e["data"]["extra"]["chains"] for e in pub
                  if e["event"] == "announce.published" and e["data"]["kind"] == "announce.chains")
    n_k = chains.count("K")
    assert r.alice.stats["n_raw"] == 2 * math.ceil(n_k / 2)                       # Eq.48
    assert r.alice.stats["check_samples"] == 2 * chains.count("C")
    assert r.alice.stats["key_samples"] == 2 * (n_k // 2)


def test_small_n_still_gives_matching_key():
    # 2026-12-10 拿掉安全界限:小輪數也出金鑰,長度 = raw key 長度(公開抽查的位元已排除)
    r = run_local(ClusterDualChain, P(64))
    assert r.alice.status == r.bob.status == "ok"
    assert r.alice.key == r.bob.key
    assert len(r.alice.key) == r.alice.stats["final_length"] == r.alice.stats["n_raw"] > 0


def test_insufficient_chain_rounds():
    # N=2 不可能同時滿足 n_K >= 2 與 n_C >= 1
    r = run_local(ClusterDualChain, P(2))
    assert r.alice.reason == "insufficient_chain_rounds"
    assert r.bob.status == "aborted"


def test_bob_quantum_ops_are_lightweight():
    # Bob 只用 I⊗H / H⊗I(論文:Bob 只需 I、H 與 Z 測量)
    for s in (0, 1):
        m = U_B[s][0]
        assert np.allclose(m @ m, np.eye(4))
        assert U_B[s][1] in ("H⊗I", "I⊗H")
