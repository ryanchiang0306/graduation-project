"""兩台電腦部署用的傳輸層:Alice / Bob 程式透過 WebSocket 連到 Channel 的 /ws/peer。"""
from __future__ import annotations

import json
import queue
import threading
from typing import Any

from websockets.exceptions import ConnectionClosed
from websockets.sync.client import ClientConnection, connect

from core.channel.packet import ContractViolation, QPacket


class WsPeerLink:
    def __init__(self, url: str, token: str, role: str, ack_timeout: float = 30.0) -> None:
        self.role = role
        self.ack_timeout = ack_timeout
        self._ws: ClientConnection = connect(
            url, additional_headers={"Authorization": f"Bearer {token}"},
            open_timeout=10, max_size=None, proxy=None).__enter__()  # 長連線,close() 收尾
        self._inbox: queue.Queue[tuple[str, Any]] = queue.Queue()
        self._control: queue.Queue[dict] = queue.Queue()
        self._send_lock = threading.Lock()
        self.closed = False
        self._reader = threading.Thread(target=self._read, daemon=True, name=f"{role}-reader")
        self._reader.start()

    def close(self) -> None:
        self._ws.close()

    def _read(self) -> None:
        try:
            for raw in self._ws:
                msg = json.loads(raw)
                t = msg.get("type")
                if t == "classical":
                    self._inbox.put(("classical", msg))
                elif t == "qpacket":
                    self._inbox.put(("qpacket", msg))
                else:
                    self._control.put(msg)
        except (ConnectionClosed, OSError):
            pass
        finally:
            self.closed = True
            self._inbox.put(("closed", None))
            self._control.put({"type": "closed"})

    def _send(self, msg: dict) -> None:
        with self._send_lock:
            self._ws.send(json.dumps(msg, ensure_ascii=False))

    def _await_control(self, want: str) -> dict:
        while True:
            try:
                m = self._control.get(timeout=self.ack_timeout)
            except queue.Empty:
                raise ContractViolation(f"等 Channel 的 {want} 逾時") from None
            t = m.get("type")
            if t == want:
                return m
            if t == "channel.error":
                raise ContractViolation(str(m.get("detail", "Channel 回報錯誤")))
            if t == "closed":
                raise ContractViolation("與 Channel 的連線中斷")

    # ---- Link
    def send_classical(self, msg: dict) -> None:
        self._send(msg)

    def recv(self, timeout: float | None) -> tuple[str, Any]:
        try:
            if timeout == 0:
                return self._inbox.get_nowait()
            return self._inbox.get(timeout=timeout)
        except queue.Empty:
            return ("timeout", None)

    def publish(self, actor: str, event: str, round_: int | None, data: dict,
                private_fields: frozenset[str], public_extra: dict | None) -> None:
        self._send({"type": "event.publish", "actor": actor, "event": event, "round": round_,
                    "data": data, "private_fields": sorted(private_fields),
                    "public_extra": public_extra})

    # ---- AliceLink
    def begin_run(self, run_id: str, protocol: str, resource: str, rounds_n: int) -> None:
        self._send({"type": "run.begin", "run_id": run_id, "protocol": protocol,
                    "resource": resource, "rounds_n": rounds_n})
        self._await_control("run.begin.ok")

    def send_packet(self, packet: QPacket) -> bool:
        self._send(packet.to_json())
        ack = self._await_control("qpacket.ack")
        if ack.get("round") != packet.round:
            raise ContractViolation(f"Channel 回覆的輪次不符:{ack.get('round')}")
        return bool(ack.get("delivered"))
