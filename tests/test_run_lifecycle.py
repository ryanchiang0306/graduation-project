"""契約 §3.3、§7:重播丟棄、run 啟動規則、沒收到 run.ack 不准開始傳輸。"""
from typing import Any

import pytest

from core.channel import mac
from core.channel.classical import Accepted, ClassicalSession, Dropped, MacFailed
from core.protocol_base import Ratio, RunParams
from core.runtime.party import run_alice
from core.substrate import Registry, Substrate
from core.substrate.client import LocalSubstrateClient
from protocols.cluster_dual_chain import ClusterDualChain

KEY = b"k"
RUN = "r-20261203T060000Z-a1b2c3"
RUN2 = "r-20261203T060100Z-d4e5f6"


def pair():
    a, b = ClassicalSession("alice", KEY), ClassicalSession("bob", KEY)
    a.begin_run(RUN)
    return a, b


def params_msg(a):
    return a.make({"kind": "run.params", "protocol": "x", "params": {}})


def test_bob_accepts_params_and_becomes_active():
    a, b = pair()
    r = b.accept(params_msg(a))
    assert isinstance(r, Accepted) and b.active_run == RUN


def test_replay_dropped():
    a, b = pair()
    m1 = params_msg(a)
    m2 = a.make({"kind": "run.ack_like"})
    assert isinstance(b.accept(m1), Accepted)
    assert isinstance(b.accept(m2), Accepted)
    assert b.accept(m2) == Dropped("replay")
    assert b.accept(m1) == Dropped("replay")


def test_gap_reported():
    a, b = pair()
    b.accept(params_msg(a))
    a.make({"kind": "x"})            # 遺失
    assert b.accept(a.make({"kind": "y"})) == Dropped("gap")


def test_non_active_run_dropped():
    a, b = pair()
    b.accept(params_msg(a))
    other = ClassicalSession("alice", KEY)
    other.begin_run(RUN2)
    other.make({"kind": "run.params", "protocol": "x", "params": {}})
    assert b.accept(other.make({"kind": "x"})) == Dropped("not_active_run")


def test_bad_mac_on_active_run_must_abort():
    a, b = pair()
    b.accept(params_msg(a))
    m = a.make({"kind": "x"})
    m["payload"]["kind"] = "y"
    assert isinstance(b.accept(m), MacFailed)
    # 不可信的訊息不能動到 seq:原本那則重送仍可接受
    m["payload"]["kind"] = "x"
    assert isinstance(b.accept(m), Accepted)


def test_forged_params_silently_dropped_and_state_untouched():
    _, b = pair()
    forged = ClassicalSession("alice", b"other-key")
    forged.begin_run(RUN)
    assert b.accept(forged.make({"kind": "run.params"})) == Dropped("bad_mac")
    assert b.active_run is None


def test_old_run_params_replay_rejected():
    a, b = pair()
    old = params_msg(a)
    b.accept(old)
    b.end_run()
    assert b.accept(old) == Dropped("replay")


def test_run_id_cannot_be_reused():
    a = ClassicalSession("alice", KEY)
    a.begin_run(RUN)
    with pytest.raises(ValueError):
        a.begin_run(RUN)


def test_only_alice_begins_runs():
    with pytest.raises(PermissionError):
        ClassicalSession("bob", KEY).begin_run(RUN)


def test_wrong_sender_dropped():
    a, b = pair()
    b.accept(params_msg(a))
    fake = ClassicalSession("bob", KEY)
    fake.active_run = RUN
    assert b.accept(fake.make({"kind": "x"})) == Dropped("wrong_sender")


def test_float_payload_cannot_be_sent():
    a, _ = pair()
    with pytest.raises(mac.MacInputError):
        a.make({"kind": "x", "rate": 0.5})


# ---- 沒收到 ack 不准開始傳輸

class SilentBobLink:
    """Bob 永遠不回應。記錄 Alice 有沒有送封包。"""

    def __init__(self):
        self.packets = 0
        self.began = False

    def begin_run(self, *a: Any) -> None:
        self.began = True

    def send_classical(self, msg: dict) -> None:
        pass

    def send_packet(self, packet) -> bool:
        self.packets += 1
        return True

    def recv(self, timeout):
        return ("timeout", None)

    def publish(self, *a: Any) -> None:
        pass


def test_no_transmission_without_ack():
    import protocols.cluster_dual_chain  # noqa: F401  註冊 cluster4
    from core.substrate.resources import REGISTRY

    reg: Registry = REGISTRY
    sub = Substrate(reg)
    link = SilentBobLink()
    out = run_alice(ClusterDualChain(), link, LocalSubstrateClient(sub, "alice"),
                    ClassicalSession("alice", KEY),
                    RunParams(8, 2, 1, Ratio(0, 1), Ratio(0, 1)), timeout=0.2, registry=reg)
    assert out.status == "aborted" and out.reason == "transport_timeout"
    assert link.packets == 0
    assert sub.active_run is None      # 中止後清掉態
