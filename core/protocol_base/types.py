"""協定共用型別(契約 §6 的 RunContext 等)。"""
from __future__ import annotations

import secrets
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation
from fractions import Fraction
from typing import Any, Literal, Protocol

from core.substrate.client import SubstrateClient

Bits = list[int]
Role = Literal["alice", "bob"]


# ---------------------------------------------------------------- Ratio

@dataclass(frozen=True)
class Ratio:
    """比率一律用兩個整數(契約 §0),不准用 float。"""

    num: int
    den: int

    def __post_init__(self) -> None:
        if self.den <= 0 or not 0 <= self.num <= self.den:
            raise ValueError(f"Ratio 必須 den > 0 且 0 <= num <= den,收到 {self.num}/{self.den}")

    @classmethod
    def parse(cls, text: str) -> Ratio:
        """十進位字串精確轉 Ratio:'0.125' → 1/8。不經過二進位 float。"""
        try:
            f = Fraction(Decimal(text.strip()))
        except (InvalidOperation, ValueError):
            raise ValueError(f"不是十進位數字:{text!r}") from None
        return cls(f.numerator, f.denominator)

    def exceeds(self, threshold: Ratio) -> bool:
        return self.num * threshold.den > threshold.num * self.den

    def to_json(self) -> dict[str, int]:
        return {"num": self.num, "den": self.den}

    @classmethod
    def from_json(cls, obj: Any) -> Ratio:
        if not isinstance(obj, dict):
            raise ValueError("Ratio 必須是 {num, den}")
        num, den = obj.get("num"), obj.get("den")
        if not all(isinstance(x, int) and not isinstance(x, bool) for x in (num, den)):
            raise ValueError("Ratio 的 num/den 必須是整數")
        return cls(num, den)  # type: ignore[arg-type]


# ---------------------------------------------------------------- 參數

@dataclass(frozen=True)
class SecurityParams:
    """安全參數以 log2 表示(ε = 2^-x),古典訊息裡不出現 float。"""

    t_ver: int = 32          # 驗證 tag 長度;ε_ver = 2^-t_ver
    eps_pe_log2: int = 32    # 參數估計失敗機率
    eps_pa_log2: int = 32    # 隱私放大誤差

    def to_json(self) -> dict[str, int]:
        return {"t_ver": self.t_ver, "eps_pe_log2": self.eps_pe_log2,
                "eps_pa_log2": self.eps_pa_log2}

    @classmethod
    def from_json(cls, obj: dict) -> SecurityParams:
        return cls(int(obj["t_ver"]), int(obj["eps_pe_log2"]), int(obj["eps_pa_log2"]))


@dataclass(frozen=True)
class RunParams:
    rounds_n: int
    min_key_rounds: int
    min_check_rounds: int
    threshold_check: Ratio
    threshold_key: Ratio
    security: SecurityParams = field(default_factory=SecurityParams)

    def __post_init__(self) -> None:
        if self.rounds_n < 1:
            raise ValueError("rounds_n 必須 >= 1")
        if self.min_key_rounds < 2 or self.min_check_rounds < 1:
            raise ValueError("論文要求 n_K,min >= 2、n_C,min >= 1")

    def to_json(self) -> dict:
        return {
            "rounds_n": self.rounds_n,
            "min_key_rounds": self.min_key_rounds,
            "min_check_rounds": self.min_check_rounds,
            "threshold_check": self.threshold_check.to_json(),
            "threshold_key": self.threshold_key.to_json(),
            "security": self.security.to_json(),
        }

    def to_event(self) -> dict:
        """run.started 的 params(契約 §5 只列這五個欄位)。"""
        d = self.to_json()
        d.pop("security")
        return d

    @classmethod
    def from_json(cls, obj: dict) -> RunParams:
        return cls(
            rounds_n=int(obj["rounds_n"]),
            min_key_rounds=int(obj["min_key_rounds"]),
            min_check_rounds=int(obj["min_check_rounds"]),
            threshold_check=Ratio.from_json(obj["threshold_check"]),
            threshold_key=Ratio.from_json(obj["threshold_key"]),
            security=SecurityParams.from_json(obj["security"]),
        )


# ---------------------------------------------------------------- 結果

@dataclass(frozen=True)
class RoundResource:
    round: int
    resource: str
    handles: tuple[str, ...]
    alice_handles: tuple[str, ...]
    bob_handles: tuple[str, ...]
    prep_label: str


@dataclass(frozen=True)
class TestResult:
    __test__ = False  # 不是 pytest 測試類別

    test: Literal["check", "key_sample"]
    errors: int        # Hamming 距離總和
    samples: int       # 測了幾個位元
    threshold: Ratio

    @property
    def rate(self) -> Ratio:
        return Ratio(self.errors, self.samples)

    @property
    def passed(self) -> bool:
        return not self.rate.exceeds(self.threshold)

    def to_event(self) -> dict:
        return {
            "test": self.test, "errors": self.errors, "samples": self.samples,
            "rate": self.rate.to_json(), "threshold": self.threshold.to_json(),
            "passed": self.passed,
        }


class AbortRun(Exception):
    """協定要中止 run。reason 必須是契約 §7 列出的原因。"""

    def __init__(self, reason: str, detail: str = "", at_round: int | None = None) -> None:
        super().__init__(f"{reason}: {detail}" if detail else reason)
        self.reason = reason
        self.detail = detail
        self.at_round = at_round


# ---------------------------------------------------------------- context

class EventSink(Protocol):
    def emit(
        self,
        event: str,
        round_: int | None,
        data: dict,
        private_fields: frozenset[str] | set[str] = frozenset(),
        public_extra: dict | None = None,
    ) -> None: ...


class NullSink:
    def emit(self, *args: Any, **kwargs: Any) -> None:
        pass


@dataclass
class RunContext:
    """協定在一個 run 裡能用的東西。量子態只能透過 substrate 碰。"""

    run_id: str
    role: Role
    params: RunParams
    substrate: SubstrateClient
    events: EventSink
    rng: secrets.SystemRandom = field(default_factory=secrets.SystemRandom)
    state: dict[str, Any] = field(default_factory=dict)   # 協定自己的古典紀錄
