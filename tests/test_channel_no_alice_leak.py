"""契約 §2:Channel 送出前的執行時檢查。"""
from dataclasses import replace

import pytest

from core.channel.packet import ContractViolation, PacketGuard, QPacket, public_rho_json
from core.qmath import matrix_to_json
from tests.conftest import RUN


@pytest.fixture
def guard(registry):
    return PacketGuard(registry, RUN, "cluster_dual_chain", "cluster4", rounds_n=10)


@pytest.fixture
def good(registry):
    return QPacket(RUN, "cluster_dual_chain", "cluster4", 3, ("q3.b1", "q3.b2"),
                   ({"label": "prepare cluster4", "matrix": None},),
                   public_rho_json(registry, "cluster4"), "1")


def test_good_packet_passes(guard, good):
    guard.check(good)


@pytest.mark.parametrize(
    "handles",
    [("q3.a1", "q3.b2"), ("q3.b1", "q3.b2", "q3.a2"), ("q3.a1", "q3.a2")],
    ids=["swap-in-alice", "extra-alice", "only-alice"],
)
def test_alice_handle_leak_raises(guard, good, handles):
    with pytest.raises(ContractViolation, match="非 Bob 側"):
        guard.check(replace(good, handles=handles))


@pytest.mark.parametrize(
    "change",
    [
        {"handles": ("q3.b1",)},                       # 遺漏
        {"handles": ("q3.b1", "q3.b1")},               # 重複
        {"handles": ("q4.b1", "q4.b2")},               # 別輪的 handle
        {"run_id": "r-20261203T060100Z-d4e5f6"},       # 錯誤 run
        {"protocol": "other"},
        {"resource": "zero1"},                         # 與本 run 不符
        {"round": 0},
        {"round": 11},
        {"gates_applied": ({"label": "H", "matrix": {"dim": 2, "data": []}},)},
    ],
    ids=["missing", "dup", "wrong-round-handles", "wrong-run", "protocol", "resource",
         "round-0", "round-over", "private-gate"],
)
def test_other_violations(guard, good, change):
    with pytest.raises(ContractViolation):
        guard.check(replace(good, **change))


def test_duplicate_round_rejected(guard, good):
    guard.check(good)
    with pytest.raises(ContractViolation, match="重複輪次"):
        guard.check(good)


def test_tampered_public_rho_rejected(guard, good):
    import numpy as np
    rho = np.zeros((4, 4))
    rho[0, 0] = 1
    with pytest.raises(ContractViolation, match="public_rho"):
        guard.check(replace(good, public_rho=matrix_to_json(rho)))


def test_unknown_resource_rejected(registry):
    with pytest.raises(ContractViolation):
        PacketGuard(registry, RUN, "x", "nope", 10)


def test_from_json_roundtrip(good):
    assert QPacket.from_json(good.to_json()) == good


def test_from_json_rejects_garbage():
    with pytest.raises(ContractViolation):
        QPacket.from_json({"v": 1, "type": "qpacket"})
    with pytest.raises(ContractViolation):
        QPacket.from_json({"v": 2})
