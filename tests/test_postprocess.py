"""後處理:Hamming 協調、Toeplitz 雜湊、暫定安全界限、Ratio。"""
import random

import pytest

from core.protocol_base import Ratio, SecurityParams
from core.protocol_base import postprocess as pp


def rand_bits(n, seed=0):
    r = random.Random(seed)
    return [r.randrange(2) for _ in range(n)]


@pytest.mark.parametrize("n", [1, 7, 8, 100, 1027])
def test_reconcile_no_error(n):
    x = rand_bits(n)
    assert pp.reconcile(x, pp.syndrome(x)) == x


@pytest.mark.parametrize("n", [5, 64, 1000])
def test_reconcile_corrects_any_single_error(n):
    x = rand_bits(n, n)
    syn = pp.syndrome(x)
    for j in range(n):
        y = list(x)
        y[j] ^= 1
        assert pp.reconcile(y, syn) == x


def test_reconcile_wrong_length_fails():
    assert pp.reconcile([0, 1, 0], "0") is None


def test_two_errors_caught_by_verification():
    # Hamming 碼可能把兩個錯「修」成三個錯 → 由驗證 tag 擋下
    x = rand_bits(200, 1)
    y = list(x)
    y[3] ^= 1
    y[50] ^= 1
    y2 = pp.reconcile(y, pp.syndrome(x))
    seed = pp.new_seed(pp.toeplitz_seed_bits(200, 32))
    if y2 is not None:
        assert y2 != x
        assert pp.toeplitz_hash(y2, 32, seed) != pp.toeplitz_hash(x, 32, seed)


def test_toeplitz_is_linear_and_deterministic():
    n, m = 300, 40
    seed = pp.new_seed(pp.toeplitz_seed_bits(n, m))
    x, y = rand_bits(n, 2), rand_bits(n, 3)
    hx, hy = pp.toeplitz_hash(x, m, seed), pp.toeplitz_hash(y, m, seed)
    hxy = pp.toeplitz_hash([a ^ b for a, b in zip(x, y, strict=True)], m, seed)
    assert hxy == [a ^ b for a, b in zip(hx, hy, strict=True)]
    assert pp.toeplitz_hash(x, m, seed) == hx
    assert len(hx) == m


def test_toeplitz_matches_definition():
    n, m = 5, 3
    seed = "a5c3"
    s = pp.seed_bits(seed, n + m - 1)
    x = [1, 0, 1, 1, 0]
    want = [sum(int(s[i - j + n - 1]) * x[j] for j in range(n)) % 2 for i in range(m)]
    assert pp.toeplitz_hash(x, m, seed) == want


def test_seed_too_short():
    with pytest.raises(ValueError):
        pp.seed_bits("ff", 9)


def test_bits_strings():
    assert pp.str_to_bits(pp.bits_to_str([1, 0, 1])) == [1, 0, 1]
    with pytest.raises(ValueError):
        pp.str_to_bits("012")


def test_final_length_behaviour():
    sec = SecurityParams()
    small = pp.final_length(32, 96, 0, 6, sec)
    big = pp.final_length(2048, 6144, 0, 12, sec)
    assert small <= 0 < big < 2048
    assert pp.final_length(2048, 6144, 300, 12, sec) < big     # 有錯誤 → 更短
    assert pp.final_length(2048, 6144, 3072, 12, sec) <= 0     # 50% 錯誤 → 沒有金鑰


def test_h2():
    assert pp.h2(0) == 0 and pp.h2(0.5) == 1 and 0.81 < pp.h2(0.25) < 0.82


def test_ratio_parse_exact():
    assert Ratio.parse("0.125") == Ratio(1, 8)
    assert Ratio.parse("0.0") == Ratio(0, 1)
    assert Ratio.parse("0.1") == Ratio(1, 10)       # 不經過二進位 float
    with pytest.raises(ValueError):
        Ratio.parse("abc")
    with pytest.raises(ValueError):
        Ratio(3, 2)


def test_ratio_compare():
    assert Ratio(1, 3).exceeds(Ratio(0, 1))
    assert not Ratio(0, 5).exceeds(Ratio(0, 1))
    assert not Ratio(1, 10).exceeds(Ratio(1, 10))
