"""單機模擬:Substrate、Channel、Alice、Bob 全在同一個 process。

和兩台電腦的部署走**同一套** ChannelCore / EventHub / EveTap / runtime 流程,
只把網路換成佇列。用在協定測試、離線 demo 與效率統計。
"""
from __future__ import annotations

import queue
import threading
from dataclasses import dataclass
from typing import Any, Callable

import numpy as np

from core.channel.classical import ClassicalSession
from core.channel.events import EventHub
from core.channel.packet import QPacket
from core.channel.relay import ChannelCore
from core.channel.tap import EveTap
from core.protocol_base.protocol import LQKDProtocol
from core.protocol_base.types import RunParams
from core.substrate.client import LocalSubstrateClient
from core.substrate.resources import REGISTRY, Registry
from core.substrate.state import Substrate

from .pace import Pacer
from .party import Outcome, run_alice, run_bob, wait_for_params

# Eve 策略:收到 tap.offer,回傳 tap.decision(或 None = 不表態,等逾時放行)
EvePolicy = Callable[[dict], dict | None]


class _LocalLink:
    def __init__(self, role: str, hub: EventHub, inbox: queue.Queue, peer: queue.Queue) -> None:
        self.role = role
        self._hub = hub
        self._inbox = inbox
        self._peer = peer

    def send_classical(self, msg: dict) -> None:
        self._peer.put(("classical", msg))

    def recv(self, timeout: float | None) -> tuple[str, Any]:
        try:
            return self._inbox.get(timeout=timeout) if timeout != 0 else self._inbox.get_nowait()
        except queue.Empty:
            return ("timeout", None)

    def publish(self, actor: str, event: str, round_: int | None, data: dict,
                private_fields: frozenset[str], public_extra: dict | None) -> None:
        self._hub.publish(event, actor, round_, data, private_fields, public_extra)


class _LocalAliceLink(_LocalLink):
    def __init__(self, hub: EventHub, inbox: queue.Queue, bob_inbox: queue.Queue,
                 channel: ChannelCore) -> None:
        super().__init__("alice", hub, inbox, bob_inbox)
        self._channel = channel

    def begin_run(self, run_id: str, protocol: str, resource: str, rounds_n: int) -> None:
        self._channel.begin_run(run_id, protocol, resource, rounds_n)

    def send_packet(self, packet: QPacket) -> bool:
        r = self._channel.transmit(packet)
        if r.packet is None:
            return False
        self._peer.put(("qpacket", r.packet.to_json()))
        return True


def scripted_eve(tap: EveTap, policy: EvePolicy) -> int:
    """接一支「程式化」的 Eve 手機。收到 offer 就照 policy 回答。回傳連線 id。"""
    conn: list[int] = []
    results: list[dict] = []

    def send(msg: dict) -> None:
        if msg.get("type") == "tap.offer" and msg.get("control"):
            d = policy(msg)
            if d is not None:
                tap.submit(conn[0], {"v": 1, "type": "tap.decision",
                                     "run_id": msg["run_id"], "round": msg["round"], **d})
        elif msg.get("type") == "tap.result":
            results.append(msg)

    conn.append(tap.connect(send))
    return conn[0]


def intercept_all(basis: str = "Z", resend: str = "as_measured") -> EvePolicy:
    return lambda offer: {"action": "measure_resend", "basis": basis, "resend": resend}


def block_round(target: int) -> EvePolicy:
    return lambda offer: ({"action": "block", "basis": None, "resend": None}
                          if offer["round"] == target else
                          {"action": "pass", "basis": None, "resend": None})


@dataclass
class LocalRun:
    alice: Outcome
    bob: Outcome
    hub: EventHub


def run_local(
    protocol_factory: Callable[[], LQKDProtocol],
    params: RunParams,
    eve: EvePolicy | None = None,
    registry: Registry = REGISTRY,
    mac_key: bytes = b"local-demo-key",
    rng: np.random.Generator | None = None,
    timeout: float = 10.0,
    decision_timeout_ms: int = 1000,
    round_delay: float | Pacer = 0.0,
) -> LocalRun:
    substrate = Substrate(registry, rng=rng)
    hub = EventHub()
    tap = EveTap(decision_timeout_ms=decision_timeout_ms)
    if eve is not None:
        scripted_eve(tap, eve)
    channel = ChannelCore(LocalSubstrateClient(substrate, "channel"), registry, hub, tap)

    a_in: queue.Queue = queue.Queue()
    b_in: queue.Queue = queue.Queue()
    alice_link = _LocalAliceLink(hub, a_in, b_in, channel)
    bob_link = _LocalLink("bob", hub, b_in, a_in)

    result: dict[str, Outcome] = {}

    def bob_main() -> None:
        session = ClassicalSession("bob", mac_key)
        params_payload = wait_for_params(bob_link, session, timeout)
        if params_payload is None:
            result["bob"] = Outcome("bob", status="aborted", reason="transport_timeout")
            return
        result["bob"] = run_bob(protocol_factory(), bob_link,
                                LocalSubstrateClient(substrate, "bob"), session,
                                params_payload, timeout)

    t = threading.Thread(target=bob_main, name="bob", daemon=True)
    t.start()
    alice = run_alice(protocol_factory(), alice_link, LocalSubstrateClient(substrate, "alice"),
                      ClassicalSession("alice", mac_key), params, timeout, registry,
                      round_delay=round_delay)
    t.join(timeout * 3)
    bob = result.get("bob", Outcome("bob", status="aborted", reason="transport_timeout"))
    return LocalRun(alice, bob, hub)
