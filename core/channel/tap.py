"""Eve tap(契約 §4)。手機連進來扮演 Eve。

- 同一時間只有一支手機握有控制權;第一支連進來的拿到
- 控制者斷線超過 control_timeout 才移交給下一支(短暫斷線可以回來)
- 每輪 offer 一次,只接受控制者在截止前的第一個合法決定;逾時或沒有控制者 → 放行

offer() 會阻塞到收到決定或逾時,所以要在工作執行緒裡呼叫。
每支手機的 send() 必須是執行緒安全的(server 會把它轉回 event loop)。
"""
from __future__ import annotations

import itertools
import threading
import time
from dataclasses import dataclass
from typing import Callable, Literal

Action = Literal["pass", "measure_resend", "block"]


@dataclass(frozen=True)
class Decision:
    action: Action
    basis: str | None = None
    resend: str | None = None
    by_control: bool = True

    @staticmethod
    def passed(by_control: bool = False) -> Decision:
        return Decision("pass", None, None, by_control)


def parse_decision(msg: object) -> Decision | None:
    """驗證 tap.decision 的欄位組合。不合法回 None。"""
    if not isinstance(msg, dict) or msg.get("v") != 1 or msg.get("type") != "tap.decision":
        return None
    action, basis, resend = msg.get("action"), msg.get("basis"), msg.get("resend")
    if action in ("pass", "block"):
        if basis is not None or resend is not None:
            return None
        return Decision(action)
    if action == "measure_resend":
        if basis not in ("Z", "X") or resend not in ("as_measured", "random"):
            return None
        return Decision(action, basis, resend)
    return None


@dataclass
class _Conn:
    id: int
    send: Callable[[dict], None]
    connected: bool = True
    left_at: float = 0.0


class EveTap:
    def __init__(
        self,
        decision_timeout_ms: int = 3000,
        control_timeout_sec: float = 10.0,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.decision_timeout_ms = decision_timeout_ms
        self.control_timeout_sec = control_timeout_sec
        self._clock = clock
        self._lock = threading.Lock()
        self._ids = itertools.count(1)
        self._queue: list[_Conn] = []       # 到達順序;隊首是控制者
        self._pending: tuple[str, int] | None = None   # (run_id, round) 等待中的 offer
        self._deadline = 0.0
        self._decision: Decision | None = None
        self._decided = threading.Event()
        self._done: set[tuple[str, int]] = set()

    # ------------------------------------------------------------ 連線管理

    def connect(self, send: Callable[[dict], None]) -> int:
        with self._lock:
            c = _Conn(next(self._ids), send)
            self._queue.append(c)
            return c.id

    def reconnect(self, conn_id: int, send: Callable[[dict], None]) -> bool:
        """斷線後在 control_timeout 內回來,保留原本的位置。"""
        with self._lock:
            self._expire_locked()
            for c in self._queue:
                if c.id == conn_id and not c.connected:
                    c.connected, c.send = True, send
                    return True
            return False

    def disconnect(self, conn_id: int) -> None:
        with self._lock:
            for c in self._queue:
                if c.id == conn_id:
                    c.connected, c.left_at = False, self._clock()

    def controller(self) -> int | None:
        with self._lock:
            return self._controller_locked()

    def reset_for_new_run(self) -> None:
        """新 run:丟掉已離線的連線,依仍在線的到達順序重新分配控制權。"""
        with self._lock:
            self._queue = [c for c in self._queue if c.connected]
            self._done.clear()

    def _expire_locked(self) -> None:
        now = self._clock()
        self._queue = [
            c for c in self._queue
            if c.connected or now - c.left_at <= self.control_timeout_sec
        ]

    def _controller_locked(self) -> int | None:
        self._expire_locked()
        return self._queue[0].id if self._queue else None

    # ------------------------------------------------------------ offer / decision

    def offer(self, run_id: str, round_: int, n_qubits: int) -> Decision:
        with self._lock:
            ctrl = self._controller_locked()
            ctrl_conn = next((c for c in self._queue if c.id == ctrl), None)
            if ctrl_conn is None or not ctrl_conn.connected:
                # 沒有在線的控制者 → 直接放行,不等
                targets = [c for c in self._queue if c.connected]
                self._pending = None
                wait = False
            else:
                targets = [c for c in self._queue if c.connected]
                self._pending = (run_id, round_)
                self._deadline = self._clock() + self.decision_timeout_ms / 1000
                self._decision = None
                self._decided.clear()
                wait = True
        for c in targets:
            c.send({
                "v": 1, "type": "tap.offer", "run_id": run_id, "round": round_,
                "n_qubits": n_qubits, "deadline_ms": self.decision_timeout_ms if wait else 0,
                "control": wait and c.id == ctrl,
            })
        if not wait:
            return Decision.passed(by_control=False)

        self._decided.wait(self.decision_timeout_ms / 1000)
        with self._lock:
            d = self._decision
            self._pending = None
            self._done.add((run_id, round_))
        return d if d is not None else Decision.passed(by_control=False)

    def submit(self, conn_id: int, msg: object) -> bool:
        """手機送來的決定。只接受:控制者、當前 run/round、截止前、第一次。"""
        d = parse_decision(msg)
        if d is None:
            return False
        assert isinstance(msg, dict)
        with self._lock:
            key = (msg.get("run_id"), msg.get("round"))
            if self._pending is None or key != self._pending or key in self._done:
                return False
            if conn_id != self._controller_locked():
                return False
            if self._clock() > self._deadline or self._decision is not None:
                return False
            self._decision = d
            self._decided.set()
            return True

    def broadcast(self, msg: dict) -> None:
        with self._lock:
            targets = [c for c in self._queue if c.connected]
        for c in targets:
            c.send(msg)

    def send_to(self, conn_id: int, msg: dict) -> None:
        with self._lock:
            c = next((c for c in self._queue if c.id == conn_id and c.connected), None)
        if c is not None:
            c.send(msg)
