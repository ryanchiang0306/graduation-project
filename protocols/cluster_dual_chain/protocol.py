"""協定 A:以四量子位元叢集態實現的雙鏈輕量化 QKD。

出處:Yang, Chiang, Kuo, "A dual-chain lightweight quantum key distribution protocol
based on cluster states"(投稿 EPJ Quantum Technology,2026-11-28 版)。
式號都指這一版。

- 資源 |C⟩ = ½(|0000⟩+|0110⟩+|1001⟩−|1111⟩),順序 qA1,qA2,qB1,qB2(Eq.1)
- Bob:每輪隨機選 KEY / CHECK 鏈,讀該鏈 control bit s,
       s=0 → H⊗I、s=1 → I⊗H,Z 測量得 (b1,b2),該鏈 s ← b1⊕b2(Eq.26–27)
- Alice:收到初始 control bit 與鏈分配後依原順序解碼,
       s=0 → I⊗H、s=1 → H⊗I,Z 測量得 (a1,a2),
       K = R_s(a),R0(a1,a2)=(a1⊕a2, a1)、R1(a1,a2)=(a2, a1⊕a2),該鏈 s ← k1⊕k2(Eq.28)
- CHECK:Bob 公布全部 CHECK 結果,Alice 算 Q_C(Eq.29)
- KEY 抽樣:Alice 隨機抽 ⌊n_K/2⌋ 輪公布,Bob 算 Q_K(Eq.30)
- raw key:剩下的 KEY 輪依原順序串接(Eq.31)

只透過 ctx.substrate 碰量子態;古典紀錄存在 ctx.state。
"""
from __future__ import annotations

from typing import ClassVar

from core.channel.packet import QPacket
from core.protocol_base.spec import ProtocolSpec
from core.protocol_base.types import AbortRun, Bits, RoundResource, RunContext, TestResult
from core.qmath import I2, H, kron, matrix_to_json
from core.substrate.resources import REGISTRY

RESOURCE = "cluster4"

# 論文 Eq.4–7
U_A = {0: (kron(I2, H), "I⊗H"), 1: (kron(H, I2), "H⊗I")}
U_B = {0: (kron(H, I2), "H⊗I"), 1: (kron(I2, H), "I⊗H")}

CHAIN_NAME = {"K": "KEY", "C": "CHECK"}


def r_map(s: int, a1: int, a2: int) -> tuple[int, int]:
    """Alice 的位元映射 R_s(論文 Eq.17–18)。"""
    return (a1 ^ a2, a1) if s == 0 else (a2, a1 ^ a2)


def _hamming(x: tuple[int, int], y: tuple[int, int]) -> int:
    return (x[0] ^ y[0]) + (x[1] ^ y[1])


def _block(s: str) -> tuple[int, int]:
    if not isinstance(s, str) or len(s) != 2 or any(c not in "01" for c in s):
        raise AbortRun("contract_violation", f"位元區塊格式錯誤:{s!r}")
    return int(s[0]), int(s[1])


def _fmt(k: tuple[int, int]) -> str:
    return f"{k[0]}{k[1]}"


class ClusterDualChain:
    spec: ClassVar[ProtocolSpec] = ProtocolSpec(
        id="cluster_dual_chain",
        display_name_zh="叢集態雙鏈輕量化量子金鑰分配",
        display_name_en="Dual-chain LQKD based on cluster states",
        quantum_resource=RESOURCE,
        qubits_prepared_per_round=4,
        qubits_sent_per_round=2,
        bits_per_round=2,
        lightweight_party="bob",
        chains=("KEY", "CHECK"),
        reference="Yang, Chiang, Kuo, EPJ Quantum Technology (submitted 2026-11-28)",
    )

    # ================================================================ Alice

    def prepare_round(self, ctx: RunContext, round_idx: int) -> RoundResource:
        r = ctx.substrate.alloc(round_idx, RESOURCE)
        ctx.state.setdefault("alice_handles", {})[round_idx] = r.alice_handles
        return RoundResource(round_idx, RESOURCE, r.handles, r.alice_handles, r.bob_handles,
                             prep_label=f"prepare {RESOURCE}")

    def decode(self, ctx: RunContext, announcements: list[dict]) -> None:
        by_kind = {a.get("kind"): a for a in announcements}
        init = by_kind.get("announce.initial_settings")
        chains_msg = by_kind.get("announce.chains")
        if init is None or chains_msg is None:
            raise AbortRun("round_index_mismatch", "缺少初始 control bit 或鏈分配")
        u = {"K": init.get("s_key"), "C": init.get("s_check")}
        chains = chains_msg.get("chains")
        n = ctx.params.rounds_n
        if u["K"] not in (0, 1) or u["C"] not in (0, 1):
            raise AbortRun("contract_violation", "初始 control bit 必須是 0 或 1")
        if not isinstance(chains, str) or len(chains) != n or set(chains) - {"K", "C"}:
            raise AbortRun("round_index_mismatch", "鏈分配長度或內容不符")

        n_k, n_c = chains.count("K"), chains.count("C")
        if n_k < ctx.params.min_key_rounds or n_c < ctx.params.min_check_rounds:
            raise AbortRun("insufficient_chain_rounds", f"n_K={n_k}, n_C={n_c}")

        handles = ctx.state["alice_handles"]
        k_a: dict[int, tuple[int, int]] = {}
        for i in range(1, n + 1):
            c = chains[i - 1]
            s = u[c]
            mat, label = U_A[s]
            hs = handles[i]
            ctx.substrate.gate(hs, mat, label)
            a1, a2 = ctx.substrate.measure(hs, "Z").outcome
            k = r_map(s, a1, a2)
            k_a[i] = k
            nxt = k[0] ^ k[1]
            # 必須用映射後的 K 更新,不能用未映射的測量結果(論文 Eq.28 下方說明)
            u[c] = nxt
            self._emit_round(ctx, i, CHAIN_NAME[c], s, mat, label, [a1, a2], list(k), nxt)

        ctx.state.update(chains=chains, k=k_a,
                         key_rounds=[i for i in range(1, n + 1) if chains[i - 1] == "K"],
                         check_rounds=[i for i in range(1, n + 1) if chains[i - 1] == "C"])

    def check_test(self, ctx: RunContext, disclosure: dict) -> TestResult:
        check = ctx.state["check_rounds"]
        idx = disclosure.get("indices")
        blocks = disclosure.get("blocks")
        if idx != check or not isinstance(blocks, list) or len(blocks) != len(check):
            raise AbortRun("contract_violation", "公布的 CHECK 輪與鏈分配不符")
        k = ctx.state["k"]
        errors = sum(_hamming(k[i], _block(b)) for i, b in zip(check, blocks, strict=True))
        return TestResult("check", errors, 2 * len(check), ctx.params.threshold_check)

    def key_sample(self, ctx: RunContext) -> dict:
        key_rounds = ctx.state["key_rounds"]
        m = len(key_rounds) // 2
        sample = sorted(ctx.rng.sample(key_rounds, m))
        ctx.state["sample"] = sample
        k = ctx.state["k"]
        return {"indices": sample, "blocks": [_fmt(k[i]) for i in sample]}

    # ================================================================ Bob

    def receive_round(self, ctx: RunContext, round_idx: int, packet: QPacket) -> None:
        st = ctx.state
        if "u" not in st:
            # 兩個初始 control bit 獨立均勻選取,傳輸期間不公開(Eq.26 上方)
            st["s_init"] = {"K": ctx.rng.randrange(2), "C": ctx.rng.randrange(2)}
            st["u"] = dict(st["s_init"])
            st["chains"] = []
            st["k"] = {}
        c = "K" if ctx.rng.randrange(2) == 0 else "C"
        s = st["u"][c]
        mat, label = U_B[s]
        # 依資源宣告的 Bob 側順序取 handle,不信任封包裡的排列
        hs = [f"q{round_idx}.{n}" for n in REGISTRY.get(RESOURCE).bob_qubits]
        if sorted(hs) != sorted(packet.handles):
            raise AbortRun("contract_violation", "封包 handle 與資源不符")
        ctx.substrate.gate(hs, mat, label)
        b1, b2 = ctx.substrate.measure(hs, "Z").outcome
        st["k"][round_idx] = (b1, b2)
        st["chains"].append(c)
        nxt = b1 ^ b2
        st["u"][c] = nxt
        self._emit_round(ctx, round_idx, CHAIN_NAME[c], s, mat, label, [b1, b2], [b1, b2], nxt)

    def announcements(self, ctx: RunContext) -> list[dict]:
        st = ctx.state
        chains = "".join(st["chains"])
        n = len(chains)
        st["key_rounds"] = [i for i in range(1, n + 1) if chains[i - 1] == "K"]
        st["check_rounds"] = [i for i in range(1, n + 1) if chains[i - 1] == "C"]
        return [
            {"kind": "announce.initial_settings",
             "s_key": st["s_init"]["K"], "s_check": st["s_init"]["C"]},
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
    def _emit_round(ctx: RunContext, i: int, chain: str, s: int, mat, label: str,
                    outcome: list[int], bits: list[int], nxt: int) -> None:
        private = {"chain", "control_bit", "matrix", "outcome", "bits"}
        ctx.events.emit("round.measured", i, {
            "chain": chain, "control_bit": s,
            "matrix": {"label": label, "matrix": matrix_to_json(mat)},
            "outcome": outcome, "bits": bits, "extra": {},
        }, private_fields=private)
        ctx.events.emit("chain.updated", i, {"chain": chain, "from": s, "to": nxt, "extra": {}},
                        private_fields={"chain", "from", "to"})
