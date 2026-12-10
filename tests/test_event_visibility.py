"""契約 §5:Eve / Stage 收不到私有資料;各串流 seq 獨立嚴格遞增;不可跨 run 補發。"""
import pytest

from core.channel.events import EVENTS, EventError, EventHub
from core.protocol_base import Ratio, RunParams
from core.runtime.local import intercept_all, run_local
from protocols.cluster_dual_chain import ClusterDualChain

PRIVATE_ROUND = ("chain", "control_bit", "matrix", "outcome", "bits")


@pytest.fixture(scope="module")
def ideal():
    return run_local(ClusterDualChain, RunParams(2048, 2, 1, Ratio(0, 1), Ratio(0, 1)))


@pytest.fixture(scope="module")
def attacked():
    return run_local(ClusterDualChain, RunParams(64, 2, 1, Ratio(0, 1), Ratio(0, 1)),
                     eve=intercept_all())


def test_run_succeeded(ideal):
    assert ideal.alice.status == "ok" and ideal.alice.key == ideal.bob.key


@pytest.mark.parametrize("stream", ["alice", "bob", "public"])
def test_seq_strictly_increasing_from_one(ideal, stream):
    seqs = [e["seq"] for e in ideal.hub.history(stream)]
    assert seqs == list(range(1, len(seqs) + 1))


def test_only_contract_events(ideal):
    assert {e["event"] for e in ideal.hub.history("public")} <= EVENTS


def test_public_never_sees_private_round_data(ideal, attacked):
    for run in (ideal, attacked):
        for e in run.hub.history("public"):
            if e["event"] == "round.measured":
                assert all(e["data"][k] is None for k in PRIVATE_ROUND)
                assert e["data"]["extra"] == {}
            if e["event"] == "chain.updated":
                assert e["data"]["chain"] is None and e["data"]["from"] is None
            if e["event"] == "packet.tapped":
                assert e["data"]["outcome"] is None


def test_owner_sees_own_but_not_peer(ideal):
    for owner, peer in (("alice", "bob"), ("bob", "alice")):
        mine = [e for e in ideal.hub.history(owner)
                if e["event"] == "round.measured" and e["actor"] == owner]
        theirs = [e for e in ideal.hub.history(owner)
                  if e["event"] == "round.measured" and e["actor"] == peer]
        assert mine and all(e["data"]["bits"] is not None for e in mine)
        assert theirs and all(e["data"]["bits"] is None for e in theirs)


def test_no_key_material_in_public(ideal):
    key = "".join(map(str, ideal.alice.key))
    for e in ideal.hub.history("public"):
        text = repr(e)
        assert "fingerprint" not in text
        assert key[:64] not in text
        if e["event"] == "key.final":
            assert set(e["data"]) == {"length", "matched", "extra"}


def test_chain_assignment_public_only_after_announcement(ideal):
    pub = ideal.hub.history("public")
    first_ann = next(i for i, e in enumerate(pub)
                     if e["event"] == "announce.published"
                     and e["data"]["kind"] == "announce.chains")
    assert "chains" in pub[first_ann]["data"]["extra"]
    before = pub[:first_ann]
    assert not any("KC" in repr(e["data"].get("extra")) for e in before)


def test_key_sample_public_has_indices_but_no_bits(ideal):
    """KEY 抽樣公布後,公開事件只帶抽到的輪號(UI 標「抽 / 留」),不帶位元"""
    pub = ideal.hub.history("public")
    ev = next(e for e in pub if e["event"] == "announce.published"
              and e["data"]["kind"] == "disclose.key_sample")
    extra = ev["data"]["extra"]
    assert set(extra) == {"indices"}
    chains = next(e["data"]["extra"]["chains"] for e in pub
                  if e["event"] == "announce.published" and e["data"]["kind"] == "announce.chains")
    key_rounds = {i + 1 for i, c in enumerate(chains) if c == "K"}
    assert extra["indices"] and set(extra["indices"]) <= key_rounds
    assert len(extra["indices"]) == len(key_rounds) // 2


def test_resubscribe_other_run_gets_reset(ideal):
    backlog, cancel = ideal.hub.subscribe("public", lambda e: None,
                                          run_id="r-20200101T000000Z-000000")
    cancel()
    assert backlog is None


def test_resubscribe_from_seq(ideal):
    backlog, cancel = ideal.hub.subscribe("public", lambda e: None,
                                          run_id=ideal.alice.run_id, from_seq=10)
    cancel()
    assert backlog and backlog[0]["seq"] == 11


# ---- EventHub 本身的規則

@pytest.fixture
def hub():
    h = EventHub()
    h.begin_run("r-20261203T060000Z-a1b2c3", "p")
    return h


def test_unknown_event_rejected(hub):
    with pytest.raises(EventError):
        hub.publish("round.secret", "alice", 1, {"extra": {}})


def test_missing_field_rejected(hub):
    with pytest.raises(EventError):
        hub.publish("key.final", "system", None, {"length": 1, "extra": {}})


def test_non_nullable_null_rejected(hub):
    with pytest.raises(EventError):
        hub.publish("key.final", "system", None, {"length": None, "matched": True, "extra": {}})


def test_cannot_mark_non_nullable_private(hub):
    with pytest.raises(EventError):
        hub.publish("key.final", "system", None, {"length": 1, "matched": True, "extra": {}},
                    private_fields={"length"})


def test_extra_filtered_for_non_owner(hub):
    hub.publish("round.measured", "bob", 1,
                {"chain": "KEY", "control_bit": 0, "matrix": None, "outcome": [1, 0],
                 "bits": [1, 0], "extra": {"secret": 1}},
                private_fields=set(PRIVATE_ROUND))
    assert hub.history("bob")[0]["data"]["extra"] == {"secret": 1}
    assert hub.history("public")[0]["data"]["extra"] == {}
    assert hub.history("alice")[0]["data"]["extra"] == {}


def test_teach_stream_sees_both_sides_unmasked(hub):
    """teach(監控畫面教學用)看得到雙方私有欄位;public 仍然全遮"""
    for actor in ("alice", "bob"):
        hub.publish("round.measured", actor, 1,
                    {"chain": "KEY", "control_bit": 1, "matrix": None, "outcome": [1, 0],
                     "bits": [1, 0], "extra": {"secret": 1}},
                    private_fields=set(PRIVATE_ROUND))
    teach = hub.history("teach")
    assert [e["data"]["control_bit"] for e in teach] == [1, 1]
    assert all(e["data"]["extra"] == {"secret": 1} for e in teach)
    assert all(e["data"]["control_bit"] is None for e in hub.history("public"))
