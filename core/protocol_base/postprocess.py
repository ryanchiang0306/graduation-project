"""後處理:資訊協調、金鑰驗證、隱私放大(論文 Eq.32–33、§4.2)。兩個協定共用。

- 協調:單向 Hamming 症候群(Alice 公布 syn(X),Bob 最多修正 1 位元,否則失敗)
- 驗證:Toeplitz 矩陣(universal-2)取 t_ver 位元 tag
- 放大:另一組獨立種子的 Toeplitz 矩陣,壓到長度 l

⚠️ final_length() 的安全界限是**暫定**的有限樣本估計(Hoeffding 上界 + 二元熵),
   論文 §4.2 明說雙鏈協定的 h* 界限尚待建立。這裡的公式只是讓流程能跑,
   正式數字要等指導教授確認後替換。
"""
from __future__ import annotations

import math
import secrets

import numpy as np

from .types import Bits, SecurityParams

# ---------------------------------------------------------------- 位元字串

def bits_to_str(bits: Bits) -> str:
    return "".join("1" if b else "0" for b in bits)


def str_to_bits(s: str) -> Bits:
    if not isinstance(s, str) or any(c not in "01" for c in s):
        raise ValueError("位元字串只能包含 0 與 1")
    return [1 if c == "1" else 0 for c in s]


def new_seed(n_bits: int) -> str:
    """回傳 hex 字串,至少 n_bits 位元的密碼學隨機數。"""
    return secrets.token_hex((n_bits + 7) // 8)


def seed_bits(seed_hex: str, n_bits: int) -> np.ndarray:
    raw = bytes.fromhex(seed_hex)
    if len(raw) * 8 < n_bits:
        raise ValueError(f"種子太短:需要 {n_bits} 位元")
    return np.unpackbits(np.frombuffer(raw, dtype=np.uint8))[:n_bits].astype(np.uint8)


# ---------------------------------------------------------------- 協調

def syndrome_bits(n: int) -> int:
    """Hamming 症候群長度 r:第 j 欄是 j+1 的二進位,需要 n.bit_length() 位元。"""
    return max(1, n.bit_length())


def syndrome(x: Bits) -> str:
    s = 0
    for j, b in enumerate(x):
        if b:
            s ^= j + 1
    return format(s, f"0{syndrome_bits(len(x))}b")


def reconcile(y: Bits, syn_x: str) -> Bits | None:
    """Bob 端解碼。相差 0 或 1 位元時回傳修正後的 Y';否則回 None(協調失敗)。"""
    if len(syn_x) != syndrome_bits(len(y)):
        return None
    diff = int(syndrome(y), 2) ^ int(syn_x, 2)
    if diff == 0:
        return list(y)
    if 1 <= diff <= len(y):
        out = list(y)
        out[diff - 1] ^= 1
        return out
    return None


# ---------------------------------------------------------------- universal-2 hash

def toeplitz_hash(x: Bits, out_len: int, seed_hex: str) -> Bits:
    """Toeplitz 矩陣 T(out_len × n)由 n + out_len − 1 位元種子決定;回傳 T·x mod 2。"""
    n = len(x)
    if out_len <= 0:
        return []
    s = seed_bits(seed_hex, n + out_len - 1)
    idx = np.arange(out_len)[:, None] - np.arange(n)[None, :] + (n - 1)
    t = s[idx]
    v = np.asarray(x, dtype=np.uint8)
    return [int(b) for b in (t.astype(np.int64) @ v.astype(np.int64)) % 2]


def toeplitz_seed_bits(n: int, out_len: int) -> int:
    return n + out_len - 1


# ---------------------------------------------------------------- 安全界限(暫定)

def h2(p: float) -> float:
    if p <= 0.0:
        return 0.0
    if p >= 0.5:
        return 1.0
    return -p * math.log2(p) - (1 - p) * math.log2(1 - p)


def error_upper_bound(errors: int, samples: int, eps_pe_log2: int) -> float:
    """Hoeffding:真實錯誤率 ≤ 觀測值 + sqrt(ln(1/ε)/(2k)),失敗機率 ≤ ε。"""
    if samples <= 0:
        return 0.5
    return errors / samples + math.sqrt(eps_pe_log2 * math.log(2) / (2 * samples))


def final_length(
    n_raw: int,
    tested_bits: int,
    errors: int,
    leak_ec: int,
    sec: SecurityParams,
) -> int:
    """可輸出的最終金鑰長度 l(暫定公式,見模組說明)。

        h* = n_raw · (1 − h2(e_u)) − leak_ec − t_ver
        l  = ⌊h* − 2·log2(1/(2ε_PA))⌋ = ⌊h* − 2·(eps_pa_log2 − 1)⌋
    """
    e_u = error_upper_bound(errors, tested_bits, sec.eps_pe_log2)
    h_star = n_raw * (1 - h2(e_u)) - leak_ec - sec.t_ver
    return math.floor(h_star - 2 * (sec.eps_pa_log2 - 1))
