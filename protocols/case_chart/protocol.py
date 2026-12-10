"""協定 B:兩方輕量化叢集態 QKD(案例表協定,非鍊式)。

出處:專題書面報告 §3.3(表 3.1、圖 3.1、§3.3.3 步驟一~五)、§3.5.3 Bell 量測電路。

- 資源 |C⟩ = ½(|0000⟩+|0110⟩+|1001⟩−|1111⟩),順序 S1,S2,S3,S4;Alice 留 S3,S4,送 S1,S2
- Bob:每輪對 S1、S2 各自隨機選 I 或 H(LogS1、LogS2),套完 Z 測量 (m1,m2)
- Alice:依 Bob 公布的操作查表 3.1
    I⊗I → I⊗I,Z 測量;Bob = (m4, m3)
    H⊗I → I⊗H,Z 測量;Bob = (m4⊕m3, m3)
    I⊗H → H⊗I,Z 測量;Bob = (m4, m3⊕m4)
    H⊗H → S3 施加 H,再 Bell 量測(CX(S3→S4) 後 S3 施加 H,Z 測量)
          (c3,c4) = 00/10/01/11 對應 Φ+/Φ−/Ψ+/Ψ−,依表 3.1 即 Bob = (c3, c4)
- 檢查(配合共用流程的兩階段,報告 §4.4.1 的 α、β):
    第一階段:Bob 傳輸時把每輪隨機標成 KEY / CHECK,公布後揭露 CHECK 輪結果,Alice 比對
    第二階段:Alice 從 KEY 輪隨機抽一半公布(報告步驟四),Bob 比對
- raw key:剩下的 KEY 輪依原順序串接,每輪 2 位元

只透過 ctx.substrate 碰量子態;古典紀錄存在 ctx.state。
"""
from __future__ import annotations

from typing import ClassVar

import numpy as np

from core.channel.packet import QPacket
from core.protocol_base.spec import ProtocolSpec
from core.protocol_base.types import AbortRun, Bits, RoundResource, RunContext, TestResult
from core.qmath import I2, H, kron, matrix_to_json
from core.substrate.resources import REGISTRY

RESOURCE = "cluster4_case"

OPS = ("II", "HI", "IH", "HH")          # Bob 對 (S1, S2) 的操作
_ONE = {"I": I2, "H": H}

CX = np.array([[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 0, 1], [0, 0, 1, 0]], dtype=np.complex128)
# Bell 量測 = CX(S3→S4) 後 S3 施加 H,再 Z 測量(報告 §3.5.3)
BELL = kron(H, I2) @ CX


def bob_gate(op: str) -> tuple[np.ndarray, str]:
    return kron(_ONE[op[0]], _ONE[op[1]]), f"{op[0]}⊗{op[1]}"


# 表 3.1:Bob 的操作 → Alice 對 (S3, S4) 的整體操作
ALICE_GATE: dict[str, tuple[np.ndarray, str]] = {
    "II": (kron(I2, I2), "I⊗I"),
    "HI": (kron(I2, H), "I⊗H"),
    "IH": (kron(H, I2), "H⊗I"),
    "HH": (BELL @ kron(H, I2), "H⊗I + Bell"),
}


def decode_bits(op: str, a3: int, a4: int) -> tuple[int, int]:
    """表 3.1:由 Alice 的測量結果推出 Bob 的兩位元 (m1, m2)。"""
    if op == "II":
        return a4, a3                 # m1=m4、m2=m3
    if op == "HI":
        return a4 ^ a3, a3            # m2=m3、m1=m4⊕m2
    if op == "IH":
        return a4, a3 ^ a4            # m1=m4、m2=m3⊕m1
    if op == "HH":
        return a3, a4                 # Φ+/Φ−/Ψ+/Ψ− → 00/10/01/11
    raise ValueError(op)


BELL_LABEL = {(0, 0): "Φ+", (1, 0): "Φ−", (0, 1): "Ψ+", (1, 1): "Ψ−"}

CHAIN_NAME = {"K": "KEY", "C": "CHECK"}


def _hamming(x: tuple[int, int], y: tuple[int, int]) -> int:
    return (x[0] ^ y[0]) + (x[1] ^ y[1])


def _block(s: object) -> tuple[int, int]:
    if not isinstance(s, str) or len(s) != 2 or any(c not in "01" for c in s):
        raise AbortRun("contract_violation", f"位元區塊格式錯誤:{s!r}")
    return int(s[0]), int(s[1])


def _fmt(k: tuple[int, int]) -> str:
    return f"{k[0]}{k[1]}"


def _log(s: object, n: int) -> str:
    if not isinstance(s, str) or len(s) != n or set(s) - {"I", "H"}:
        raise AbortRun("round_index_mismatch", "操作紀錄長度或內容不符")
    return s


class CaseChart:
    # 不另外抽樣 KEY 回合(2026-12-11 決定):竊聽檢測只看 CHECK 回合,KEY 回合全部留作金鑰。
    # runtime 看到 False 就跳過 key_sample / key_sampling_test
    key_sampling: ClassVar[bool] = False

    spec: ClassVar[ProtocolSpec] = ProtocolSpec(
        id="case_chart",
        display_name_zh="兩方輕量化叢集態量子金鑰分配(案例表)",
        display_name_en="Two-party lightweight cluster-state QKD (case chart)",
        quantum_resource=RESOURCE,
        qubits_prepared_per_round=4,
        qubits_sent_per_round=2,
        bits_per_round=2,
        lightweight_party="bob",
        chains=("KEY", "CHECK"),
        reference="專題書面報告 §3.3(表 3.1、圖 3.1)",
    )

    # ================================================================ Alice

    def prepare_round(self, ctx: RunContext, round_idx: int) -> RoundResource:
        r = ctx.substrate.alloc(round_idx, RESOURCE)
        ctx.state.setdefault("alice_handles", {})[round_idx] = r.alice_handles
        return RoundResource(round_idx, RESOURCE, r.handles, r.alice_handles, r.bob_handles,
                             prep_label=f"prepare {RESOURCE}")

    def decode(self, ctx: RunContext, announcements: list[dict]) -> None:
        by_kind = {a.get("kind"): a for a in announcements}
        ops_msg = by_kind.get("announce.ops")
        chains_msg = by_kind.get("announce.chains")
        if ops_msg is None or chains_msg is None:
            raise AbortRun("round_index_mismatch", "缺少操作紀錄或 KEY/CHECK 分配")
        n = ctx.params.rounds_n
        log1 = _log(ops_msg.get("log_s1"), n)
        log2 = _log(ops_msg.get("log_s2"), n)
        chains = chains_msg.get("chains")
        if not isinstance(chains, str) or len(chains) != n or set(chains) - {"K", "C"}:
            raise AbortRun("round_index_mismatch", "KEY/CHECK 分配長度或內容不符")

        n_k, n_c = chains.count("K"), chains.count("C")
        if n_k < ctx.params.min_key_rounds or n_c < ctx.params.min_check_rounds:
            raise AbortRun("insufficient_chain_rounds", f"n_K={n_k}, n_C={n_c}")

        handles = ctx.state["alice_handles"]
        k_a: dict[int, tuple[int, int]] = {}
        for i in range(1, n + 1):
            op = log1[i - 1] + log2[i - 1]
            mat, label = ALICE_GATE[op]
            hs = list(handles[i])        # 依資源宣告順序 (s3, s4)
            ctx.substrate.gate(hs, mat, label)
            a3, a4 = ctx.substrate.measure(hs, "Z").outcome
            k = decode_bits(op, a3, a4)
            k_a[i] = k
            extra = {"bob_ops": f"{op[0]}⊗{op[1]}"}
            if op == "HH":
                extra["bell"] = BELL_LABEL[(a3, a4)]
            self._emit_round(ctx, i, CHAIN_NAME[chains[i - 1]], mat, label, [a3, a4], list(k), extra)

        ctx.state.update(chains=chains, k=k_a,
                         key_rounds=[i for i in range(1, n + 1) if chains[i - 1] == "K"],
                         check_rounds=[i for i in range(1, n + 1) if chains[i - 1] == "C"])

    def check_test(self, ctx: RunContext, disclosure: dict) -> TestResult:
        check = ctx.state["check_rounds"]
        idx = disclosure.get("indices")
        blocks = disclosure.get("blocks")
        if idx != check or not isinstance(blocks, list) or len(blocks) != len(check):
            raise AbortRun("contract_violation", "公布的 CHECK 輪與分配不符")
        k = ctx.state["k"]
        errors = sum(_hamming(k[i], _block(b)) for i, b in zip(check, blocks, strict=True))
        return TestResult("check", errors, 2 * len(check), ctx.params.threshold_check)

    def key_sample(self, ctx: RunContext) -> dict:
        key_rounds = ctx.state["key_rounds"]
        sample = sorted(ctx.rng.sample(key_rounds, len(key_rounds) // 2))
        ctx.state["sample"] = sample
        k = ctx.state["k"]
        return {"indices": sample, "blocks": [_fmt(k[i]) for i in sample]}

    # ================================================================ Bob

    def receive_round(self, ctx: RunContext, round_idx: int, packet: QPacket) -> None:
        st = ctx.state
        if "k" not in st:
            st.update(k={}, chains=[], log1=[], log2=[])
        op = ("I", "H")[ctx.rng.randrange(2)] + ("I", "H")[ctx.rng.randrange(2)]
        c = "K" if ctx.rng.randrange(2) == 0 else "C"
        mat, label = bob_gate(op)
        # 依資源宣告的 Bob 側順序 (s1, s2) 取 handle,不信任封包裡的排列
        hs = [f"q{round_idx}.{n}" for n in REGISTRY.get(RESOURCE).bob_qubits]
        if sorted(hs) != sorted(packet.handles):
            raise AbortRun("contract_violation", "封包 handle 與資源不符")
        ctx.substrate.gate(hs, mat, label)
        b1, b2 = ctx.substrate.measure(hs, "Z").outcome
        st["k"][round_idx] = (b1, b2)
        st["chains"].append(c)
        st["log1"].append(op[0])
        st["log2"].append(op[1])
        self._emit_round(ctx, round_idx, CHAIN_NAME[c], mat, label, [b1, b2], [b1, b2], {})

    def announcements(self, ctx: RunContext) -> list[dict]:
        st = ctx.state
        chains = "".join(st["chains"])
        n = len(chains)
        st["key_rounds"] = [i for i in range(1, n + 1) if chains[i - 1] == "K"]
        st["check_rounds"] = [i for i in range(1, n + 1) if chains[i - 1] == "C"]
        return [
            # 報告步驟二:Bob 把兩條操作紀錄透過認證古典通道傳給 Alice
            {"kind": "announce.ops", "log_s1": "".join(st["log1"]), "log_s2": "".join(st["log2"])},
            {"kind": "announce.chains", "chains": chains},
        ]

    def disclose_check(self, ctx: RunContext) -> dict:
        check = ctx.state["check_rounds"]
        k = ctx.state["k"]
        return {"indices": check, "blocks": [_fmt(k[i]) for i in check]}

    def key_sampling_test(self, ctx: RunContext, disclosure: dict) -> TestResult:
        key_rounds = ctx.state["key_rounds"]
        idx = disclosure.get("indices")
        blocks = disclosure.get("blocks")
        m = len(key_rounds) // 2
        if (not isinstance(idx, list) or len(idx) != m or len(set(idx)) != m
                or not set(idx) <= set(key_rounds) or idx != sorted(idx)
                or not isinstance(blocks, list) or len(blocks) != m):
            raise AbortRun("contract_violation", "KEY 抽樣不合法")
        ctx.state["sample"] = idx
        k = ctx.state["k"]
        errors = sum(_hamming(k[i], _block(b)) for i, b in zip(idx, blocks, strict=True))
        return TestResult("key_sample", errors, 2 * m, ctx.params.threshold_key)

    # ================================================================ 雙方

    def raw_bits(self, ctx: RunContext) -> Bits:
        sample = set(ctx.state["sample"])
        k = ctx.state["k"]
        out: Bits = []
        for i in ctx.state["key_rounds"]:
            if i not in sample:
                out.extend(k[i])
        return out

    # ================================================================ 事件

    @staticmethod
    def _emit_round(ctx: RunContext, i: int, chain: str, mat, label: str,
                    outcome: list[int], bits: list[int], extra: dict) -> None:
        # 非鍊式:沒有 control bit,也不發 chain.updated
        ctx.events.emit("round.measured", i, {
            "chain": chain, "control_bit": None,
            "matrix": {"label": label, "matrix": matrix_to_json(mat)},
            "outcome": outcome, "bits": bits, "extra": extra,
        }, private_fields={"chain", "matrix", "outcome", "bits"})
