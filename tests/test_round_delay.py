"""每輪停頓(demo 速度設定):只改節奏,不改結果。"""
import time

from core.protocol_base import Ratio, RunParams, SecurityParams
from core.runtime.local import run_local
from core.runtime.pace import Pacer
from protocols.cluster_dual_chain import ClusterDualChain

# 放寬安全參數,讓小 N 也能跑到產生金鑰
P = RunParams(32, 2, 1, Ratio(0, 1), Ratio(0, 1), security=SecurityParams(4, 2, 2))


def test_round_delay_slows_transmission_but_keys_still_match():
    t0 = time.monotonic()
    r = run_local(ClusterDualChain, P, round_delay=0.02)
    elapsed = time.monotonic() - t0
    assert elapsed >= 31 * 0.02                  # N-1 個間隔
    assert r.alice.status == r.bob.status
    assert r.alice.reason != "transport_timeout"
    if r.alice.status == "ok":
        assert r.alice.key == r.bob.key


def _run_in_thread(pacer, timeout):
    import threading
    box = {}
    t = threading.Thread(target=lambda: box.setdefault("r", run_local(ClusterDualChain, P, timeout=timeout,
                                                                        round_delay=pacer)))
    t.start()
    return t, box


def test_pause_longer_than_packet_timeout_does_not_abort():
    """暫停比 Bob 等封包的逾時還久:Bob 收到 run.pace 就不倒數,繼續後照常完成。"""
    pacer = Pacer(0.01)
    t, box = _run_in_thread(pacer, timeout=1.0)
    time.sleep(0.1)
    pacer.set(paused=True)
    time.sleep(2.5)                              # > timeout=1.0
    pacer.set(paused=False)
    t.join(30)
    r = box["r"]
    assert r.alice.reason != "transport_timeout" and r.bob.reason != "transport_timeout"
    assert r.alice.status == r.bob.status
    if r.alice.status == "ok":
        assert r.alice.key == r.bob.key
    kinds = [e["data"]["kind"] for e in r.hub.history("public") if e["event"] == "announce.published"]
    assert kinds.count("run.pace") == 2          # 暫停、繼續各一則,且不打亂協定訊息順序


def test_speed_can_change_mid_run():
    """一開始每輪停 5 秒,跑起來後改成 0:不用等 32×5 秒就結束。"""
    pacer = Pacer(5.0)
    t0 = time.monotonic()
    t, box = _run_in_thread(pacer, timeout=10.0)
    time.sleep(0.3)
    pacer.set(delay_s=0.0)
    t.join(30)
    assert time.monotonic() - t0 < 10
    assert box["r"].alice.status == box["r"].bob.status


def test_step_while_paused_sends_exactly_one_round():
    """暫停中按「下一輪」:一次只多送一輪;連按不累積;不重送暫停通知;繼續後照常完成。"""
    pacer = Pacer(0.01)
    assert not pacer.step()                      # 沒暫停時不能逐輪
    t, box = _run_in_thread(pacer, timeout=1.0)
    time.sleep(0.1)
    pacer.set(paused=True)
    time.sleep(0.3)
    for _ in range(3):
        assert pacer.step() and pacer.step()     # 連按兩下 = 一輪
        time.sleep(1.5)                          # > timeout=1.0:逐輪中 Bob 也不能逾時
    pacer.set(paused=False)
    t.join(30)
    r = box["r"]
    assert r.alice.reason != "transport_timeout" and r.bob.reason != "transport_timeout"
    assert r.alice.status == r.bob.status == "ok"
    assert r.alice.key == r.bob.key
    kinds = [e["data"]["kind"] for e in r.hub.history("public") if e["event"] == "announce.published"]
    assert kinds.count("run.pace") == 2



def test_each_step_releases_exactly_one_round():
    pacer = Pacer(0.0)
    pacer.set(paused=True)                       # 一開始就暫停:第 1 輪送完就停
    t, box = _run_in_thread(pacer, timeout=5.0)
    time.sleep(0.5)
    assert pacer.steps_taken == 0                # 暫停中沒按就不送
    pacer.step()
    pacer.step()
    time.sleep(0.5)
    assert pacer.steps_taken == 1                # 連按兩下只放一輪
    pacer.set(paused=False)
    t.join(30)
    assert box["r"].alice.status == "ok"
