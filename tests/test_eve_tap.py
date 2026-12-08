"""契約 §4:Eve 控制權、決定驗證、逾時放行。"""
import threading

from core.channel.tap import Decision, EveTap, parse_decision

RUN = "r-20261203T060000Z-a1b2c3"


class Clock:
    def __init__(self):
        self.t = 0.0

    def __call__(self):
        return self.t


def decision(round_=1, **kw):
    d = {"v": 1, "type": "tap.decision", "run_id": RUN, "round": round_,
         "action": "pass", "basis": None, "resend": None}
    d.update(kw)
    return d


def test_parse_decision_field_combinations():
    assert parse_decision(decision()) == Decision("pass")
    assert parse_decision(decision(action="block")) == Decision("block")
    assert parse_decision(decision(action="measure_resend", basis="X", resend="random")) \
        == Decision("measure_resend", "X", "random")
    assert parse_decision(decision(action="pass", basis="Z")) is None
    assert parse_decision(decision(action="measure_resend", basis=None, resend="random")) is None
    assert parse_decision(decision(action="measure_resend", basis="Y", resend="random")) is None
    assert parse_decision(decision(action="peek")) is None


def test_no_eve_passes_immediately():
    tap = EveTap(decision_timeout_ms=10_000)
    d = tap.offer(RUN, 1, 2)
    assert d.action == "pass" and not d.by_control


def test_first_connection_controls():
    tap = EveTap()
    got: dict[int, list] = {1: [], 2: []}
    a = tap.connect(got[1].append)
    tap.connect(got[2].append)
    assert tap.controller() == a


def test_last_press_wins_among_phones():
    """v0.8:每支在線手機都能按,截止前最後一個決定生效。"""
    tap = EveTap(decision_timeout_ms=2000)
    ids = {}

    def first_send(msg):
        if msg["type"] == "tap.offer":
            assert msg["control"] is True
            assert tap.submit(ids["a"], decision(action="block"))

    def second_send(msg):
        if msg["type"] == "tap.offer":
            assert msg["control"] is True
            assert tap.submit(ids["b"], decision(action="measure_resend", basis="Z",
                                                 resend="as_measured"))

    ids["a"] = tap.connect(first_send)
    ids["b"] = tap.connect(second_send)
    d = tap.offer(RUN, 1, 2)
    assert d == Decision("measure_resend", "Z", "as_measured", True)


def test_all_phones_pressed_ends_early():
    tap = EveTap(decision_timeout_ms=60_000)
    ids = {}

    def send(msg):
        if msg["type"] == "tap.offer":
            assert tap.submit(ids["a"], decision(action="block"))

    ids["a"] = tap.connect(send)
    assert tap.offer(RUN, 1, 2).action == "block"     # 不會卡 60 秒


def test_disabled_eve_passes_without_waiting():
    tap = EveTap(decision_timeout_ms=60_000)
    got = []
    cid = tap.connect(got.append)
    tap.set_enabled(False)
    assert got[-1] == {"v": 1, "type": "tap.status", "enabled": False}
    assert not tap.can_control(cid)
    assert tap.offer(RUN, 1, 2).action == "pass"
    assert got[-1]["control"] is False and got[-1]["deadline_ms"] == 0
    tap.set_enabled(True)
    assert tap.can_control(cid)


def test_wrong_round_or_late_rejected():
    tap = EveTap(decision_timeout_ms=50)
    cid = tap.connect(lambda m: None)
    assert not tap.submit(cid, decision())           # 沒有進行中的 offer
    d = tap.offer(RUN, 1, 2)                          # 沒人回答 → 逾時放行
    assert d.action == "pass" and not d.by_control
    assert not tap.submit(cid, decision(round_=1))   # 遲到


def test_timeout_passes_while_waiting():
    tap = EveTap(decision_timeout_ms=100)
    tap.connect(lambda m: None)
    t = threading.Thread(target=lambda: None)
    t.start()
    assert tap.offer(RUN, 5, 2).action == "pass"
    t.join()


def test_reconnect_within_timeout_keeps_conn_id():
    clock = Clock()
    tap = EveTap(control_timeout_sec=10, clock=clock)
    a = tap.connect(lambda m: None)
    tap.connect(lambda m: None)
    assert tap.phones() == 2
    tap.disconnect(a)
    assert tap.phones() == 1
    clock.t = 5
    assert tap.reconnect(a, lambda m: None)   # 短暫斷線可以回來
    tap.disconnect(a)
    clock.t = 16
    assert not tap.reconnect(a, lambda m: None)   # 超過 10 秒就當新連線


def test_disconnected_controller_means_pass_without_waiting():
    clock = Clock()
    tap = EveTap(decision_timeout_ms=60_000, clock=clock)
    a = tap.connect(lambda m: None)
    tap.disconnect(a)
    assert tap.offer(RUN, 1, 2).action == "pass"   # 不會卡 60 秒


def test_new_run_reassigns_by_arrival_among_connected():
    tap = EveTap()
    a = tap.connect(lambda m: None)
    b = tap.connect(lambda m: None)
    tap.disconnect(a)
    tap.reset_for_new_run()
    assert tap.controller() == b
