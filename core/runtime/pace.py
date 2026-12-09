"""傳輸節奏(demo 速度):每輪停多久、要不要暫停。

run 進行中可以由網頁改(POST /api/pace)。只影響節奏,不影響協定結果。
暫停與繼續時 Alice 會送一則經認證的 `run.pace` 古典訊息,讓 Bob 暫停時不倒數封包逾時(契約 §3.4)。
"""
from __future__ import annotations

import threading

MAX_DELAY_MS = 10_000        # 每輪最多停 10 秒;Bob 等封包的逾時是 30 秒
MAX_PAUSE_S = 30 * 60        # 暫停超過 30 分鐘視為沒人在顧,中止(transport_timeout)


class Pacer:
    def __init__(self, delay_s: float = 0.0) -> None:
        self._cond = threading.Condition()
        self._delay = max(0.0, delay_s)
        self._paused = False
        self._steps = 0
        self.steps_taken = 0      # 逐輪放行了幾輪(測試用)

    def set(self, delay_s: float | None = None, paused: bool | None = None) -> None:
        with self._cond:
            if delay_s is not None:
                self._delay = max(0.0, delay_s)
            if paused is not None:
                self._paused = paused
                if not paused:
                    self._steps = 0
            self._cond.notify_all()

    def step(self) -> bool:
        """暫停中多送一輪(「下一輪」按鈕)。沒在暫停就不做事,回 False。"""
        with self._cond:
            if not self._paused:
                return False
            self._steps = min(self._steps + 1, 1)   # 連按不累積,一次只放一輪
            self._cond.notify_all()
            return True

    def take_step(self) -> bool:
        with self._cond:
            if self._steps > 0:
                self._steps -= 1
                self.steps_taken += 1
                return True
            return False

    def snapshot(self) -> tuple[float, bool]:
        with self._cond:
            return self._delay, self._paused

    def wait_change(self, timeout: float) -> None:
        """最多等 timeout 秒;中途有人改設定就提早醒來。"""
        with self._cond:
            self._cond.wait(timeout)

    def to_json(self) -> dict:
        delay, paused = self.snapshot()
        return {"delay_ms": round(delay * 1000), "paused": paused}
