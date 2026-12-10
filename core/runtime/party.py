"""Alice / Bob 的共用流程(論文 §3、契約 §3.4、§7)。兩個協定走同一套。

傳輸層(Link)只負責把訊息送到對方;這裡負責:
- 古典訊息的簽章、驗章、順序(ClassicalSession)
- 依序呼叫協定的 hook
- 後處理(協調 → 驗證 → 放大)
- 中止:發 run.abort、發 run.aborted 事件、Alice 清掉 Substrate 的態
"""
from __future__ import annotations

import collections
import secrets
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Callable, Protocol

from core.channel.classical import Accepted, ClassicalSession, Dropped, MacFailed
from core.channel.packet import ContractViolation, QPacket, public_rho_json
from core.protocol_base import postprocess as pp
from core.protocol_base.protocol import LQKDProtocol
from core.protocol_base.types import AbortRun, Bits, Ratio, RunContext, RunParams, TestResult
from core.substrate.client import SubstrateClient
from core.substrate.errors import SubstrateError
from core.substrate.resources import REGISTRY, Registry

from .pace import MAX_PAUSE_S, Pacer


def new_run_id() -> str:
    now = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    return f"r-{now}-{secrets.token_hex(3)}"


# ---------------------------------------------------------------- 傳輸層介面

class Link(Protocol):
    def send_classical(self, msg: dict) -> None: ...
    def recv(self, timeout: float | None) -> tuple[str, Any]:
        """回傳 ("classical", msg) / ("qpacket", obj) / ("timeout", None) / ("closed", None)。"""
    def publish(self, actor: str, event: str, round_: int | None, data: dict,
                private_fields: frozenset[str], public_extra: dict | None) -> None: ...


class AliceLink(Link, Protocol):
    def begin_run(self, run_id: str, protocol: str, resource: str, rounds_n: int) -> None: ...
    def send_packet(self, packet: QPacket) -> bool:
        """送出封包,阻塞到 Channel 處理完。True = 已交付 Bob,False = 被 Eve 丟棄。
        違規時拋 ContractViolation。"""


class Emitter:
    """給協定用的 EventSink:actor 固定是自己。runtime 另外可以用 system 身分發。"""

    def __init__(self, link: Link, role: str) -> None:
        self._link = link
        self.role = role

    def emit(self, event: str, round_: int | None, data: dict,
             private_fields: frozenset[str] | set[str] = frozenset(),
             public_extra: dict | None = None, actor: str | None = None) -> None:
        self._link.publish(actor or self.role, event, round_, data,
                           frozenset(private_fields), public_extra)


# ---------------------------------------------------------------- 結果

@dataclass
class Outcome:
    role: str
    run_id: str | None = None
    status: str = "running"          # ok / aborted
    reason: str | None = None
    detail: str = ""
    key: Bits | None = None
    stats: dict[str, Any] = field(default_factory=dict)


class PeerAborted(Exception):
    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


# ---------------------------------------------------------------- 共用

_SUMMARY: dict[str, str] = {
    "run.params": "公布本次參數",
    "run.ack": "接受本次 run",
    "transmission.complete": "全部輪次收完",
    "announce.initial_settings": "公布初始 control bit",
    "announce.chains": "公布鏈分配",
    "announce.ops": "公布操作紀錄",
    "decode.complete": "解碼完成",
    "disclose.check": "公布 CHECK 輪結果",
    "test.check_result": "回報 CHECK 錯誤率",
    "disclose.key_sample": "公布 KEY 抽樣",
    "test.key_result": "回報 KEY 抽樣錯誤率",
    "reconcile.syndrome": "送出協調症候群",
    "verify.tag": "送出驗證 tag",
    "verify.result": "驗證 tag 一致",
    "amplify.seed": "送出隱私放大種子",
    "run.complete": "最終金鑰完成",
    "run.abort": "中止",
}


class _Party:
    def __init__(self, role: str, link: Link, session: ClassicalSession,
                 timeout: float) -> None:
        self.role = role
        self.link = link
        self.session = session
        self.timeout = timeout
        self.events = Emitter(link, role)
        self._classical: collections.deque[dict] = collections.deque()   # 未驗證
        self._accepted: collections.deque[dict] = collections.deque()    # 已驗證的 payload
        self._packets: collections.deque[Any] = collections.deque()
        self.peer_paused = False   # 對方送了 run.pace {paused: true}:傳輸暫停中,不倒數封包逾時
        self.paused_since: float | None = None   # 自己這邊(Alice)暫停中:已通知過 Bob,逐輪送時不再重送

    # ---- 古典
    def send(self, payload: dict, public_extra: dict | None = None, summary: str | None = None) -> None:
        msg = self.session.make(payload)
        self.link.send_classical(msg)
        kind = payload["kind"]
        self.events.emit("announce.published", None,
                         {"kind": kind, "summary": summary or _SUMMARY.get(kind, kind),
                          "extra": public_extra or {}})

    def _pump(self, deadline: float | None) -> bool:
        """從 link 收一則,分到對應佇列。逾時回 False。"""
        left = None if deadline is None else max(0.0, deadline - time.monotonic())
        kind, obj = self.link.recv(left)
        if kind == "classical":
            self._classical.append(obj)
        elif kind == "qpacket":
            self._packets.append(obj)
        elif kind == "closed":
            raise AbortRun("transport_timeout", "連線中斷")
        elif kind == "timeout":
            return False
        return True

    def _drain_classical(self) -> None:
        """驗證所有已收到的古典訊息,放進 _accepted。對方中止 → PeerAborted。"""
        while self._classical:
            r = self.session.accept(self._classical.popleft())
            if isinstance(r, Accepted):
                if r.payload.get("kind") == "run.abort":
                    raise PeerAborted(str(r.payload.get("reason", "unknown")))
                if r.payload.get("kind") == "run.pace":
                    # 只是節奏控制,不是協定步驟:不進佇列,免得打亂 expect() 的順序
                    self.peer_paused = r.payload.get("paused") is True
                    continue
                self._accepted.append(r.payload)
            elif isinstance(r, MacFailed):
                raise AbortRun("mac_verify_failed")
            elif isinstance(r, Dropped) and r.reason == "gap":
                raise AbortRun("transport_timeout", "古典訊息序號有缺口")

    def poll(self) -> None:
        """不阻塞:把目前到達的訊息收進來並驗證(傳輸中用來及早發現對方中止)。"""
        while self._pump(time.monotonic()):
            pass
        self._drain_classical()

    def _next_classical(self, deadline: float | None) -> dict | None:
        """收下一則**已驗證**的古典 payload;沒有就回 None(逾時)。"""
        while True:
            self._drain_classical()
            if self._accepted:
                return self._accepted.popleft()
            if not self._pump(deadline):
                return None

    def expect(self, kind: str) -> dict:
        deadline = time.monotonic() + self.timeout
        p = self._next_classical(deadline)
        if p is None:
            raise AbortRun("transport_timeout", f"等 {kind} 逾時")
        if p.get("kind") != kind:
            raise AbortRun("round_index_mismatch", f"預期 {kind},收到 {p.get('kind')}")
        return p

    def next_packet(self) -> Any:
        deadline = time.monotonic() + self.timeout
        paused_since: float | None = None
        while not self._packets:
            self._drain_classical()   # 傳輸中也可能收到 run.abort、run.pace
            now = time.monotonic()
            if self.peer_paused:
                # 暫停中:一秒一秒地等,不算逾時;但暫停太久(Alice 那邊沒人顧)還是要中止
                paused_since = paused_since or now
                if now - paused_since > MAX_PAUSE_S + self.timeout:
                    raise AbortRun("transport_timeout", "傳輸暫停太久")
                self._pump(now + 1.0)
                continue
            if paused_since is not None:
                paused_since = None
                deadline = now + self.timeout   # 剛繼續:重新開始倒數
            if not self._pump(deadline):
                raise AbortRun("transport_timeout", "等量子封包逾時")
        return self._packets.popleft()

    # ---- 中止
    def abort(self, reason: str, detail: str, at_round: int | None) -> None:
        if self.session.active_run is not None:
            try:
                self.link.send_classical(self.session.make({"kind": "run.abort", "reason": reason}))
            except Exception:  # noqa: BLE001  連線已斷也要繼續收尾
                pass
        try:
            self.events.emit("run.aborted", at_round,
                             {"reason": reason, "at_round": at_round, "extra": {}},
                             actor="system")
        except Exception:  # noqa: BLE001
            pass


def _pace(party: _Party, pacer: Pacer) -> None:
    """第 1 輪之前(一開始就暫停時)或兩輪之間依 Pacer 停頓。
    暫停 / 繼續時通知 Bob(run.pace),等待中持續收訊息以及早發現中止。"""
    start = time.monotonic()
    while True:
        delay, paused = pacer.snapshot()
        now = time.monotonic()
        if paused:
            if party.paused_since is None:
                party.paused_since = now
                party.send({"kind": "run.pace", "paused": True}, public_extra={"paused": True},
                           summary="Alice 暫停傳輸")
            if pacer.take_step():
                return   # 暫停中按「下一輪」:只送一輪,送完繼續停著(Bob 那邊也維持暫停,不倒數逾時)
            if now - party.paused_since > MAX_PAUSE_S:
                raise AbortRun("transport_timeout", "傳輸暫停太久")
            party.poll()
            pacer.wait_change(0.5)
            continue
        if party.paused_since is not None:
            party.paused_since = None
            party.send({"kind": "run.pace", "paused": False}, public_extra={"paused": False},
                       summary="Alice 繼續傳輸")
            return   # 剛繼續就直接送下一輪,不再多停一次
        left = start + delay - now
        if left <= 0:
            return
        party.poll()
        pacer.wait_change(min(left, 0.25))   # 中途改速度會提早醒來,重算剩多久


def _test_event(party: _Party, result: TestResult) -> None:
    party.events.emit("test.result", None, {**result.to_event(), "extra": {}})


def _step(party: _Party, step: str, detail: str, ok: bool = True) -> None:
    party.events.emit("postprocess.step", None,
                      {"step": step, "detail": detail, "ok": ok, "extra": {}})


# ---------------------------------------------------------------- Alice

def _key_sampling(protocol: LQKDProtocol) -> bool:
    """這個協定的 KEY 輪要不要另外抽樣公開比對(協定類別的 key_sampling,沒寫就是要)。
    False(案例表,2026-12-11 決定):竊聽檢測只看 CHECK 錯誤率,KEY 輪全部留作金鑰;
    不送 disclose.key_sample / test.key_result,也沒有 key_sample 的 test.result 事件。
    Alice、Bob 用同一個協定類別判斷,兩邊一定一致。"""
    return bool(getattr(protocol, "key_sampling", True))


def run_alice(
    protocol: LQKDProtocol,
    link: AliceLink,
    substrate: SubstrateClient,
    session: ClassicalSession,
    params: RunParams,
    timeout: float = 30.0,
    registry: Registry = REGISTRY,
    run_id: str | None = None,
    on_round: Callable[[int], None] | None = None,
    round_delay: float | Pacer = 0.0,
) -> Outcome:
    """round_delay:每輪送完後停幾秒,或一個 Pacer(run 中可改速度、可暫停)。
    只影響節奏,不影響協定。"""
    pacer = round_delay if isinstance(round_delay, Pacer) else Pacer(round_delay)
    spec = protocol.spec
    party = _Party("alice", link, session, timeout)
    out = Outcome("alice")
    run_id = run_id or new_run_id()
    out.run_id = run_id
    at_round: int | None = None
    started = False
    try:
        substrate.start_run(run_id)
        started = True
        session.begin_run(run_id)
        link.begin_run(run_id, spec.id, spec.quantum_resource, params.rounds_n)
        ctx = RunContext(run_id, "alice", params, substrate, party.events)

        party.events.emit("run.started", None,
                          {"params": params.to_event(), "spec": spec.to_event(), "extra": {}},
                          actor="system")
        party.send({"kind": "run.params", "protocol": spec.id, "params": params.to_json()})
        party.expect("run.ack")

        rho = public_rho_json(registry, spec.quantum_resource)
        if pacer.snapshot()[1]:
            _pace(party, pacer)   # 「初次示範」:一開始就停住,按「下一輪」才送第 1 輪
        for i in range(1, params.rounds_n + 1):
            at_round = i
            res = protocol.prepare_round(ctx, i)
            party.events.emit("round.prepared", i, {
                "resource": res.resource, "handles": list(res.handles),
                "alice_handles": list(res.alice_handles), "bob_handles": list(res.bob_handles),
                "matrix": {"label": res.prep_label, "matrix": None}, "extra": {},
            })
            substrate.handoff(res.bob_handles, "channel")
            gates = ({"label": res.prep_label, "matrix": None},)
            packet = QPacket(run_id, spec.id, res.resource, i, res.bob_handles, gates, rho,
                             str(time.time_ns()))
            party.events.emit("packet.sent", i, {
                "handles": list(res.bob_handles), "public_rho": rho,
                "gates_applied": [dict(g) for g in gates], "extra": {},
            })
            link.send_packet(packet)   # 被丟棄時 Bob 會發現輪次對不上而中止
            party.poll()
            if on_round:
                on_round(i)
            if i < params.rounds_n:
                _pace(party, pacer)
        at_round = None

        done = party.expect("transmission.complete")
        n_ann = done.get("announcements")
        if not isinstance(n_ann, int) or n_ann < 0:
            raise AbortRun("round_index_mismatch", "transmission.complete 缺 announcements")
        anns = []
        for _ in range(n_ann):
            p = party._next_classical(time.monotonic() + timeout)
            if p is None:
                raise AbortRun("transport_timeout", "等公布資訊逾時")
            anns.append(p)
        protocol.decode(ctx, anns)
        party.send({"kind": "decode.complete"})

        check = protocol.check_test(ctx, party.expect("disclose.check"))
        _test_event(party, check)
        if not check.passed:
            raise AbortRun("check_threshold_exceeded")
        party.send({"kind": "test.check_result", "passed": True,
                    "errors": check.errors, "samples": check.samples,
                    "rate": check.rate.to_json()})

        if _key_sampling(protocol):
            sample = protocol.key_sample(ctx)
            # 抽了哪幾輪本來就在古典通道公開;只把輪號放進公開事件給 UI 標「抽樣 / 留作金鑰」(位元不放)
            idx = sample.get("indices")
            party.send({**sample, "kind": "disclose.key_sample"},
                       public_extra={"indices": list(idx)} if isinstance(idx, list) else None)
            kr = party.expect("test.key_result")
            key_errors, key_samples = int(kr["errors"]), int(kr["samples"])
        else:
            ctx.state["sample"] = []   # 沒抽樣:所有 KEY 輪都留作金鑰(raw_bits 讀這個)
            key_errors = key_samples = 0

        # ---- 後處理
        x = protocol.raw_bits(ctx)
        n = len(x)
        out.stats.update(n_raw=n, check_errors=check.errors, check_samples=check.samples,
                         key_errors=key_errors, key_samples=key_samples)
        if n == 0:
            raise AbortRun("no_positive_key_length", "raw key 為空")
        syn = pp.syndrome(x)
        party.send({"kind": "reconcile.syndrome", "n": n, "syndrome": syn})
        _step(party, "reconcile", f"Hamming 症候群 {len(syn)} 位元")

        sec = params.security
        seed_v = pp.new_seed(pp.toeplitz_seed_bits(n, sec.t_ver))
        tag = pp.bits_to_str(pp.toeplitz_hash(x, sec.t_ver, seed_v))
        party.send({"kind": "verify.tag", "seed": seed_v, "tag": tag})
        party.expect("verify.result")
        _step(party, "verify", f"{sec.t_ver} 位元 tag 一致")

        tested = check.samples + key_samples
        # 不套安全界限(2026-12-10 決定拿掉):最終金鑰長度 = raw key 長度(公開抽查的位元已排除)。
        # 協調、驗證、隱私放大照做;錯誤率超標仍由上面的 CHECK / KEY 門檻中止
        length = n
        out.stats.update(final_length=length, tested_bits=tested)
        seed_pa = pp.new_seed(pp.toeplitz_seed_bits(n, length))
        party.send({"kind": "amplify.seed", "seed": seed_pa, "length": length})
        key = pp.toeplitz_hash(x, length, seed_pa)
        _step(party, "amplify", f"{n} → {length} 位元")
        party.expect("run.complete")

        party.events.emit("key.final", None,
                          {"length": length, "matched": True, "extra": {}}, actor="system")
        out.status, out.key = "ok", key
    except AbortRun as e:
        out.status, out.reason, out.detail = "aborted", e.reason, e.detail
        party.abort(e.reason, e.detail, e.at_round if e.at_round is not None else at_round)
    except (ContractViolation, SubstrateError) as e:
        out.status, out.reason, out.detail = "aborted", "contract_violation", str(e)
        party.abort("contract_violation", str(e), at_round)
    except PeerAborted as e:
        out.status, out.reason = "aborted", e.reason
    finally:
        session.end_run()
        if started:
            try:
                substrate.end_run()
            except Exception:  # noqa: BLE001
                pass
    return out


# ---------------------------------------------------------------- Bob

def wait_for_params(link: Link, session: ClassicalSession, timeout: float | None) -> dict | None:
    """Bob 閒置時等 Alice 的 run.params。其他訊息丟掉。"""
    deadline = None if timeout is None else time.monotonic() + timeout
    while True:
        left = None if deadline is None else max(0.0, deadline - time.monotonic())
        kind, obj = link.recv(left)
        if kind in ("timeout", "closed"):
            return None
        if kind != "classical":
            continue
        r = session.accept(obj)
        if isinstance(r, Accepted) and r.payload.get("kind") == "run.params":
            return r.payload


def run_bob(
    protocol: LQKDProtocol,
    link: Link,
    substrate: SubstrateClient,
    session: ClassicalSession,
    params_payload: dict,
    timeout: float = 30.0,
) -> Outcome:
    party = _Party("bob", link, session, timeout)
    out = Outcome("bob", run_id=session.active_run)
    at_round: int | None = None
    try:
        if params_payload.get("protocol") != protocol.spec.id:
            raise AbortRun("contract_violation", f"協定不符:{params_payload.get('protocol')}")
        params = RunParams.from_json(params_payload["params"])
        run_id = session.active_run
        assert run_id is not None
        substrate.use_run(run_id)
        ctx = RunContext(run_id, "bob", params, substrate, party.events)
        party.send({"kind": "run.ack"})

        for i in range(1, params.rounds_n + 1):
            at_round = i
            obj = party.next_packet()
            packet = QPacket.from_json(obj)
            if packet.run_id != run_id or packet.round != i:
                raise AbortRun("round_index_mismatch", f"預期第 {i} 輪,收到第 {packet.round} 輪")
            protocol.receive_round(ctx, i, packet)
        at_round = None

        anns = protocol.announcements(ctx)
        party.send({"kind": "transmission.complete", "rounds": params.rounds_n,
                    "announcements": len(anns)})
        for a in anns:
            # 公布資訊本來就是公開的古典訊息,原樣放進公開事件的 extra 給 UI 畫鏈
            party.send(a, public_extra={k: v for k, v in a.items() if k != "kind"})

        party.expect("decode.complete")
        party.send({**protocol.disclose_check(ctx), "kind": "disclose.check"})
        party.expect("test.check_result")

        if _key_sampling(protocol):
            key = protocol.key_sampling_test(ctx, party.expect("disclose.key_sample"))
            _test_event(party, key)
            if not key.passed:
                raise AbortRun("key_threshold_exceeded")
            party.send({"kind": "test.key_result", "passed": True, "errors": key.errors,
                        "samples": key.samples, "rate": key.rate.to_json()})
        else:
            ctx.state["sample"] = []   # 與 Alice 一致:所有 KEY 輪都留作金鑰

        y = protocol.raw_bits(ctx)
        syn = party.expect("reconcile.syndrome")
        if syn.get("n") != len(y):
            raise AbortRun("reconciliation_failed", "raw key 長度不一致")
        y2 = pp.reconcile(y, str(syn.get("syndrome", "")))
        if y2 is None:
            raise AbortRun("reconciliation_failed")
        _step(party, "reconcile", "症候群解碼成功")

        tag_msg = party.expect("verify.tag")
        sec = params.security
        mine = pp.bits_to_str(pp.toeplitz_hash(y2, sec.t_ver, str(tag_msg["seed"])))
        if mine != tag_msg.get("tag"):
            raise AbortRun("verification_failed")
        party.send({"kind": "verify.result", "ok": True})
        _step(party, "verify", f"{sec.t_ver} 位元 tag 一致")

        amp = party.expect("amplify.seed")
        length = int(amp["length"])
        final = pp.toeplitz_hash(y2, length, str(amp["seed"]))
        _step(party, "amplify", f"{len(y2)} → {length} 位元")
        party.send({"kind": "run.complete"})
        party.events.emit("key.final", None,
                          {"length": length, "matched": True, "extra": {}}, actor="system")
        out.status, out.key = "ok", final
        out.stats.update(n_raw=len(y2), final_length=length)
    except AbortRun as e:
        out.status, out.reason, out.detail = "aborted", e.reason, e.detail
        party.abort(e.reason, e.detail, e.at_round if e.at_round is not None else at_round)
    except (ContractViolation, SubstrateError) as e:
        out.status, out.reason, out.detail = "aborted", "contract_violation", str(e)
        party.abort("contract_violation", str(e), at_round)
    except PeerAborted as e:
        out.status, out.reason = "aborted", e.reason
    finally:
        session.end_run()
    return out


__all__ = [
    "AliceLink", "Emitter", "Link", "Outcome", "PeerAborted",
    "new_run_id", "run_alice", "run_bob", "wait_for_params", "Ratio",
]
