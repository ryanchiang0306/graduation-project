"""事件串流(契約 §5)。UI 唯一資料來源。

四條串流,各自獨立編 seq(從 1 開始,嚴格遞增):
- alice:Alice 自己的完整事件 + 其他人的公開版本
- bob  :Bob 自己的完整事件 + 其他人的公開版本
- public:Eve 手機與 Stage 看的。所有私有欄位都是 null
- teach:投影的監控畫面教學用,雙方完整事件都不遮蔽(契約 §5 v0.9.2;只准 Channel 本機訂閱,見 server.py)

發布者在 publish() 時宣告哪些 data 欄位是私有的(private_fields)與公開版的 extra。
非擁有者的串流裡,私有欄位一律填 null、extra 換成 public_extra。
"""
from __future__ import annotations

import threading
import time
from copy import deepcopy
from dataclasses import dataclass, field
from typing import Any, Callable

EVENTS = frozenset({
    "run.started", "round.prepared", "packet.sent", "packet.tapped",
    "round.measured", "chain.updated", "announce.published", "test.result",
    "postprocess.step", "key.final", "run.aborted",
})
ACTORS = frozenset({"alice", "bob", "eve", "system"})
STREAMS = ("alice", "bob", "public", "teach")

# 每種事件 data 的欄位(不含 extra)與可為 null 的欄位(契約 §5 型別定義)
SCHEMA: dict[str, tuple[frozenset[str], frozenset[str]]] = {
    "run.started": (frozenset({"params", "spec"}), frozenset()),
    "round.prepared": (
        frozenset({"resource", "handles", "alice_handles", "bob_handles", "matrix"}), frozenset()),
    "packet.sent": (frozenset({"handles", "public_rho", "gates_applied"}), frozenset()),
    "packet.tapped": (
        frozenset({"action", "basis", "outcome", "resend", "by_control"}),
        frozenset({"basis", "outcome", "resend"})),
    "round.measured": (
        frozenset({"chain", "control_bit", "matrix", "outcome", "bits"}),
        frozenset({"chain", "control_bit", "matrix", "outcome", "bits"})),
    "chain.updated": (frozenset({"chain", "from", "to"}), frozenset({"chain", "from", "to"})),
    "announce.published": (frozenset({"kind", "summary"}), frozenset()),
    "test.result": (
        frozenset({"test", "errors", "samples", "rate", "threshold", "passed"}), frozenset()),
    "postprocess.step": (frozenset({"step", "detail", "ok"}), frozenset()),
    "key.final": (frozenset({"length", "matched"}), frozenset()),
    "run.aborted": (frozenset({"reason", "at_round"}), frozenset({"at_round"})),
}


class EventError(ValueError):
    pass


def _copy(x: Any) -> Any:
    """事件 data 的深拷貝。data 幾乎都是 JSON 型別(dict / list / tuple / 純量),
    直接遞迴複製比 copy.deepcopy 快好幾倍(每則事件要拷三份,傳輸中每秒上百則);
    其他型別才交給 deepcopy。"""
    if isinstance(x, dict):
        return {k: _copy(v) for k, v in x.items()}
    if isinstance(x, list):
        return [_copy(v) for v in x]
    if isinstance(x, tuple):
        return tuple(_copy(v) for v in x)
    if x is None or isinstance(x, (str, int, float, bool)):
        return x
    return deepcopy(x)


def _check(event: str, actor: str, data: dict, private: frozenset[str]) -> None:
    if event not in EVENTS:
        raise EventError(f"不准新增事件類型:{event!r}")
    if actor not in ACTORS:
        raise EventError(f"actor 不合法:{actor!r}")
    fields, nullable = SCHEMA[event]
    got = set(data) - {"extra"}
    if got != fields:
        raise EventError(f"{event} 欄位不符:多 {sorted(got - fields)} 少 {sorted(fields - got)}")
    if "extra" not in data or not isinstance(data["extra"], dict):
        raise EventError(f"{event} 必須有 extra 物件(沒資料填 {{}})")
    for k, v in data.items():
        if v is None and k not in nullable:
            raise EventError(f"{event}.{k} 不可為 null")
    bad = private - nullable
    if bad:
        raise EventError(f"{event} 只有 nullable 欄位可以設為私有:{sorted(bad)}")


@dataclass
class _Stream:
    seq: int = 0
    history: list[dict] = field(default_factory=list)
    listeners: list[Callable[[dict], None]] = field(default_factory=list)


class EventHub:
    """執行緒安全。listener 在 publish 的執行緒裡被呼叫,自己要負責轉到 event loop。"""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.run_id: str | None = None
        self.protocol: str | None = None
        self._streams = {s: _Stream() for s in STREAMS}

    def begin_run(self, run_id: str, protocol: str) -> None:
        """新 run:各串流 seq 歸零、清掉舊歷史(不可跨 run 補發)。listener 保留。"""
        with self._lock:
            self.run_id = run_id
            self.protocol = protocol
            for s in self._streams.values():
                s.seq = 0
                s.history.clear()

    def publish(
        self,
        event: str,
        actor: str,
        round_: int | None,
        data: dict[str, Any],
        private_fields: frozenset[str] | set[str] = frozenset(),
        public_extra: dict[str, Any] | None = None,
    ) -> None:
        private = frozenset(private_fields)
        _check(event, actor, data, private)
        with self._lock:
            if self.run_id is None:
                raise EventError("沒有 active run")
            ts = str(time.time_ns())
            out: list[tuple[_Stream, dict]] = []
            for name, stream in self._streams.items():
                owner = name == actor or name == "teach"
                d = _copy(data)
                if not owner:
                    for k in private:
                        d[k] = None
                    if private or public_extra is not None:
                        d["extra"] = _copy(public_extra) if public_extra is not None else {}
                stream.seq += 1
                env = {
                    "v": 1,
                    "seq": stream.seq,
                    "run_id": self.run_id,
                    "protocol": self.protocol,
                    "event": event,
                    "round": round_,
                    "actor": actor,
                    "ts_ns": ts,
                    "data": d,
                }
                stream.history.append(env)
                out.append((stream, env))
            calls = [(fn, env) for stream, env in out for fn in list(stream.listeners)]
        for fn, env in calls:
            fn(env)

    def subscribe(
        self,
        stream: str,
        listener: Callable[[dict], None],
        run_id: str | None = None,
        from_seq: int = 0,
    ) -> tuple[list[dict] | None, Callable[[], None]]:
        """回傳 (補發的歷史, 取消訂閱函式)。run_id 不是目前的 run → 歷史為 None,前端要重設畫面。"""
        if stream not in self._streams:
            raise EventError(f"沒有這條串流:{stream!r}")
        with self._lock:
            s = self._streams[stream]
            if run_id is not None and run_id != self.run_id:
                backlog = None
            else:
                backlog = [e for e in s.history if e["seq"] > from_seq]
            s.listeners.append(listener)

        def cancel() -> None:
            with self._lock:
                if listener in s.listeners:
                    s.listeners.remove(listener)

        return backlog, cancel

    def history(self, stream: str) -> list[dict]:
        with self._lock:
            return list(self._streams[stream].history)
