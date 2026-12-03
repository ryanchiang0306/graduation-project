"""已認證古典訊息的收發狀態(契約 §3.1、§3.3、§7)。

每個參與者(alice / bob)各持有一個 ClassicalSession:
- make():組訊息、seq +1、簽章
- accept():先驗結構與 MAC,通過才更新 run / seq 狀態
"""
from __future__ import annotations

import re
import time
from dataclasses import dataclass
from typing import Literal

from . import mac as macmod

Party = Literal["alice", "bob"]
RUN_ID = re.compile(r"^r-\d{8}T\d{6}Z-[0-9a-f]{6}$")
_KIND = re.compile(r"^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$")


def now_ns() -> str:
    return str(time.time_ns())


@dataclass(frozen=True)
class Accepted:
    payload: dict
    seq: int


@dataclass(frozen=True)
class Dropped:
    reason: str            # replay / not_active_run / malformed / wrong_sender


@dataclass(frozen=True)
class MacFailed:
    """active run 的訊息驗章失敗 → 呼叫端要中止 run 並發 mac_verify_failed。"""


Result = Accepted | Dropped | MacFailed


class ClassicalSession:
    def __init__(self, me: Party, key: bytes) -> None:
        if me not in ("alice", "bob"):
            raise ValueError(f"me 必須是 alice 或 bob,收到 {me!r}")
        if not key:
            raise ValueError("CLASSICAL_MAC_KEY 不可為空")
        self.me: Party = me
        self.peer: Party = "bob" if me == "alice" else "alice"
        self._key = key
        self.active_run: str | None = None
        self._used: set[str] = set()
        self._out_seq = 0
        self._in_seq = 0

    # ------------------------------------------------------------ run

    def begin_run(self, run_id: str) -> None:
        """Alice 開新 run。用過的 run_id 不准再用。"""
        if self.me != "alice":
            raise PermissionError("只有 Alice 能開 run")
        if not RUN_ID.match(run_id):
            raise ValueError(f"run_id 格式錯誤:{run_id!r}")
        if run_id in self._used:
            raise ValueError(f"run_id 已使用過:{run_id}")
        self._activate(run_id)

    def end_run(self) -> None:
        self.active_run = None

    def _activate(self, run_id: str) -> None:
        self._used.add(run_id)
        self.active_run = run_id
        self._out_seq = 0
        self._in_seq = 0

    # ------------------------------------------------------------ 發送

    def make(self, payload: dict) -> dict:
        if self.active_run is None:
            raise RuntimeError("沒有 active run,不能發訊息")
        kind = payload.get("kind")
        if not isinstance(kind, str) or not _KIND.match(kind):
            raise macmod.MacInputError(f"payload.kind 不合法:{kind!r}")
        self._out_seq += 1
        msg = {
            "v": 1,
            "type": "classical",
            "run_id": self.active_run,
            "seq": self._out_seq,
            "from": self.me,
            "ts_ns": now_ns(),
            "payload": payload,
        }
        msg["mac"] = macmod.sign(msg, self._key)
        return msg

    # ------------------------------------------------------------ 接收

    def accept(self, msg: object) -> Result:
        if not self._well_formed(msg):
            return Dropped("malformed")
        assert isinstance(msg, dict)
        if msg["from"] != self.peer:
            return Dropped("wrong_sender")
        run_id = msg["run_id"]
        is_new_params = (
            self.me == "bob"
            and msg["payload"].get("kind") == "run.params"
            and run_id != self.active_run
        )
        if run_id != self.active_run and not is_new_params:
            return Dropped("not_active_run")
        if is_new_params and (run_id in self._used or msg["seq"] != 1):
            return Dropped("replay")

        if not macmod.verify(msg, self._key):
            # 非 active run 的偽造 params:靜默丟棄;active run 的驗章失敗:要中止
            return Dropped("bad_mac") if is_new_params else MacFailed()

        # 通過驗證後才動狀態
        if is_new_params:
            self._activate(run_id)
        if msg["seq"] <= self._in_seq:
            return Dropped("replay")
        if msg["seq"] != self._in_seq + 1:
            return Dropped("gap")
        self._in_seq = msg["seq"]
        return Accepted(payload=msg["payload"], seq=msg["seq"])

    @staticmethod
    def _well_formed(msg: object) -> bool:
        if not isinstance(msg, dict):
            return False
        try:
            macmod.validate({k: v for k, v in msg.items() if k != "mac"})
        except macmod.MacInputError:
            return False
        return (
            msg.get("v") == 1
            and msg.get("type") == "classical"
            and isinstance(msg.get("run_id"), str)
            and isinstance(msg.get("seq"), int)
            and not isinstance(msg.get("seq"), bool)
            and msg["seq"] >= 1
            and msg.get("from") in ("alice", "bob")
            and isinstance(msg.get("ts_ns"), str)
            and msg["ts_ns"].isdigit()
            and isinstance(msg.get("payload"), dict)
            and isinstance(msg["payload"].get("kind"), str)
            and isinstance(msg.get("mac"), str)
        )
