"""協定介面(契約 §6)。

協定只負責「本協定特有」的部分;共用流程(run.params/ack、封包轉送、
訊息順序、後處理、事件)由 core.runtime 負責,兩個協定走完全相同的流程。

呼叫順序(runtime 保證):

    Alice                                   Bob
    -----                                   ---
    for i in 1..N: prepare_round(i)  ──►    receive_round(i, packet)
                                            announcements()  → 古典訊息
    decode(announcements)
                                            disclose_check() → 古典訊息
    check_test(disclosure)
    key_sample()            → 古典訊息
                                            key_sampling_test(disclosure)
    raw_bits()                              raw_bits()

協定類別寫 `key_sampling: ClassVar[bool] = False` 時,runtime 跳過 key_sample / key_sampling_test 這一步
(不抽樣,KEY 輪全部留作金鑰;runtime 把 ctx.state["sample"] 設成空清單)。沒寫就是要抽樣。
"""
from __future__ import annotations

from typing import ClassVar, Protocol

from core.channel.packet import QPacket

from .spec import ProtocolSpec
from .types import Bits, RoundResource, RunContext, TestResult


class LQKDProtocol(Protocol):
    spec: ClassVar[ProtocolSpec]

    # ---- Alice ----
    def prepare_round(self, ctx: RunContext, round_idx: int) -> RoundResource:
        """製備本輪資源(透過 ctx.substrate.alloc)。runtime 負責送出 Bob 側 handle。"""

    def decode(self, ctx: RunContext, announcements: list[dict]) -> None:
        """收到 Bob 傳輸後公布的資訊,解碼所有輪次並固定本地結果。不足下限要拋 AbortRun。"""

    def check_test(self, ctx: RunContext, disclosure: dict) -> TestResult:
        """用 Bob 公布的 CHECK 結果算錯誤率。"""

    def key_sample(self, ctx: RunContext) -> dict:
        """選 KEY 抽樣並回傳要公布的 payload(kind 由 runtime 補上)。"""

    # ---- Bob ----
    def receive_round(self, ctx: RunContext, round_idx: int, packet: QPacket) -> None:
        """選鏈、讀 control bit、套閘、測量、更新鏈。"""

    def announcements(self, ctx: RunContext) -> list[dict]:
        """傳輸結束後要公布的古典 payload(每個都要有 kind)。"""

    def disclose_check(self, ctx: RunContext) -> dict:
        """Alice 解碼完成後,公布 CHECK 輪的結果。"""

    def key_sampling_test(self, ctx: RunContext, disclosure: dict) -> TestResult:
        """用 Alice 公布的 KEY 抽樣算錯誤率。"""

    # ---- 雙方 ----
    def raw_bits(self, ctx: RunContext) -> Bits:
        """扣掉公開過的位元後,本地保留的 raw key(依原始輪次順序)。"""
