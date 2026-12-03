"""core.protocol_base — 協定共用介面與型別(契約 §6)。"""
from .protocol import LQKDProtocol
from .spec import ProtocolSpec
from .types import (
    AbortRun,
    Bits,
    EventSink,
    NullSink,
    Ratio,
    RoundResource,
    RunContext,
    RunParams,
    SecurityParams,
    TestResult,
)

__all__ = [
    "LQKDProtocol", "ProtocolSpec",
    "AbortRun", "Bits", "EventSink", "NullSink", "Ratio", "RoundResource", "RunContext",
    "RunParams", "SecurityParams", "TestResult",
]
