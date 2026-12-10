import { useEffect, useRef, useState } from "react";
import { percent } from "../lib/ratio";
import { phase } from "../lib/runView";
import { useEventStream, wsUrl } from "../lib/stream";
import type { Basis, Bit } from "../lib/types";
import { fmt, S } from "../ui";
import { BriefingOverlay } from "./common";

type Offer = { run_id: string; round: number; deadline: number; control: boolean };
type Result = { round: number; outcome: Bit[] | null; note: string };

const BTN = "h-16 w-full rounded-lg text-xl font-bold";   // ≥56px 高(UI 規則 §6)

/** 手機 Eve:最多三個按鈕,一次只問一件事,只看得到物理上拿得到的東西 */
export function Eve() {
  const { view } = useEventStream("public");
  const [online, setOnline] = useState(false);
  const [control, setControl] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [step, setStep] = useState<"choose" | "basis">("choose");
  const [result, setResult] = useState<Result | null>(null);
  const [now, setNow] = useState(Date.now());
  const ws = useRef<WebSocket | null>(null);

  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    const open = () => {
      const cid = sessionStorage.getItem("eve_conn_id");
      const sock = new WebSocket(wsUrl(`/ws/eve${cid ? `?conn_id=${cid}` : ""}`));
      ws.current = sock;
      sock.onopen = () => setOnline(true);
      sock.onmessage = (m) => {
        const msg = JSON.parse(m.data as string);
        if (msg.type === "tap.hello") {
          sessionStorage.setItem("eve_conn_id", String(msg.conn_id));
          setControl(!!msg.control);
        } else if (msg.type === "tap.status") {
          setControl(!!msg.enabled);
          if (!msg.enabled) setOffer(null);
        } else if (msg.type === "tap.offer") {
          setControl(!!msg.control);
          setNow(Date.now());
          setResult(null);
          setStep("choose");
          setSent(null);
          setOffer(msg.control && msg.deadline_ms > 0
            ? { run_id: msg.run_id, round: msg.round, deadline: Date.now() + msg.deadline_ms, control: true }
            : null);
        } else if (msg.type === "tap.result") {
          setResult({ round: msg.round, outcome: msg.outcome, note: msg.note });
          setSent(null);
          setOffer((o) => (o && o.round === msg.round ? null : o));
        }
      };
      sock.onclose = () => {
        setOnline(false);
        setOffer(null);
        setSent(null);
        if (!stopped) timer = window.setTimeout(open, 1000);
      };
    };
    open();
    return () => { stopped = true; window.clearTimeout(timer); ws.current?.close(); };
  }, []);

  useEffect(() => {
    if (!offer) return;
    const t = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(t);
  }, [offer]);

  const decide = (action: "pass" | "block" | "measure_resend", basis: Basis | null = null) => {
    if (!offer || !control || Date.now() >= offer.deadline || ws.current?.readyState !== WebSocket.OPEN) return;
    ws.current.send(JSON.stringify({
      v: 1, type: "tap.decision", run_id: offer.run_id, round: offer.round, action,
      basis: action === "measure_resend" ? basis : null,
      resend: action === "measure_resend" ? "as_measured" : null,
    }));
    setSent(action === "measure_resend" ? `${S.tap.measure}(${basis})` : action === "pass" ? S.tap.pass : S.tap.block);
    setOffer(null);
  };

  useEffect(() => {
    if (offer && now >= offer.deadline) {
      setOffer(null);
      setStep("choose");
    }
  }, [offer, now]);

  const round = offer?.round ?? view.currentRound;
  const current = view.rounds[round - 1];
  const pending = !!offer || (!!current?.sent && !current.tapped);
  const blocked = current?.tapped?.action === "block";
  const attacked = current?.tapped?.action === "measure_resend";
  const ph = phase(view);
  const failed = Object.values(view.tests).find((t) => t && !t.passed);
  const left = offer ? Math.max(0, Math.ceil((offer.deadline - now) / 1000)) : 0;

  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col gap-4 p-4 text-lg">
      <BriefingOverlay url="/api/info" />
      {!control && <div className="rounded-md bg-state-warn p-3 text-center font-bold text-bg-base">{S.eve.audience}</div>}
      {!online && <div className="rounded-md bg-state-danger p-3 text-center font-bold text-bg-base">{S.eve.disconnected}</div>}
      <h1 className="text-center text-2xl font-bold text-actor-eve">{S.eve.title}</h1>
      {control && <div className="text-center text-fg-muted">{S.eve.control}</div>}

      <section className="rounded-lg border border-line bg-bg-panel p-4" aria-label={S.eve.channel}>
        <div className="flex justify-between text-sm text-fg-muted">
          <span>{S.eve.channel}</span><span className="font-mono">{round > 0 ? `#${round}` : "—"}</span>
        </div>
        <div className="mt-4 flex justify-between font-bold">
          <span className="text-actor-alice">{S.role.alice}</span>
          <span className="text-actor-eve">{S.role.eve}</span>
          <span className="text-actor-bob">{S.role.bob}</span>
        </div>
        <div className="relative my-4 h-8 overflow-hidden" aria-hidden="true">
          <div className="absolute inset-x-0 top-1/2 h-0.5 bg-line" />
          {round > 0 && <div key={`${view.runId}:${round}:${pending}:${blocked}:${attacked}`}
            className={`absolute inset-y-0 ${pending ? "left-0 right-1/2" : "left-1/2 right-4"}`}>
            {blocked
              ? <span className="absolute left-0 text-2xl font-bold text-state-danger">×</span>
              : <>
                <span className={`anim-packet absolute inset-0 motion-reduce:hidden`}>
                  <span className={`absolute top-2 h-4 w-4 rounded-full ${attacked ? "bg-actor-eve" : "bg-accent"}`} />
                </span>
                <span className={`absolute right-0 top-2 hidden h-4 w-4 rounded-full motion-reduce:block ${attacked ? "bg-actor-eve" : "bg-accent"}`} />
              </>}
          </div>}
        </div>
        <p className="text-center font-bold" role="status">{round === 0 ? S.eve.waiting : pending ? S.eve.atEve : blocked ? S.eve.blocked : attacked ? S.eve.resent : S.eve.forwarded}</p>
        <p className="mt-2 text-sm text-fg-muted">{S.eve.diagram}</p>
      </section>

      {offer && step === "choose" && (
        <div className="flex flex-col gap-4">
          <div className="text-center text-xl">{fmt(S.eve.offer, { i: offer.round })}</div>
          <p className="text-sm text-fg-muted">{S.eve.attackHelp}</p>
          <button className={`${BTN} bg-bg-raised`} onClick={() => decide("pass")}>{S.tap.pass}</button>
          <button className={`${BTN} bg-actor-eve text-bg-base`} onClick={() => setStep("basis")}>{S.tap.measure}</button>
          <button className={`${BTN} bg-state-danger text-bg-base`} onClick={() => decide("block")}>{S.tap.block}</button>
          <div className="text-center text-sm text-fg-muted">{fmt(S.eve.deadline, { s: left })}</div>
        </div>
      )}
      {offer && step === "basis" && (
        <div className="flex flex-col gap-4">
          <div className="text-center text-xl">{S.eve.chooseBasis}</div>
          <button className={`${BTN} bg-actor-eve text-bg-base`} onClick={() => decide("measure_resend", "Z")}>{S.eve.basisZ}</button>
          <button className={`${BTN} bg-actor-eve text-bg-base`} onClick={() => decide("measure_resend", "X")}>{S.eve.basisX}</button>
          <button className={`${BTN} bg-bg-raised`} onClick={() => setStep("choose")}>{S.eve.back}</button>
          <div className="text-center text-sm text-fg-muted">{fmt(S.eve.deadline, { s: left })}</div>
        </div>
      )}
      {sent && !offer && (
        <div className="rounded-lg bg-bg-panel p-4 text-center text-base">{fmt(S.eve.sent, { a: sent })}</div>
      )}
      {!offer && !sent && ph !== "done" && ph !== "aborted" && (
        <div className="anim-waiting text-center text-fg-muted">{S.eve.waiting}</div>
      )}

      {result && (
        <div className="rounded-lg bg-bg-panel p-4 text-center">
          <div className="text-sm text-fg-muted">#{result.round}</div>
          {result.outcome
            ? <div className="font-mono text-3xl font-bold">{fmt(S.eve.youMeasured, { bits: result.outcome.join("") })}</div>
            : null}
          <div className="text-base text-fg-muted">{result.note}</div>
        </div>
      )}

      {view.eveRounds > 0 && !failed && ph !== "done" && (
        <div className="text-center text-base text-actor-eve">{fmt(S.eve.tally, { n: view.eveRounds })}</div>
      )}

      {failed && (
        <div className="flex flex-col gap-2 rounded-lg bg-state-danger p-4 text-center text-bg-base">
          <div className="text-2xl font-bold">{fmt(S.eve.caught, { test: S.test[failed.test], rate: percent(failed.rate) })}</div>
          {/* 為什麼被抓:數字都是公開的測試結果(errors / samples),不是私有位元 */}
          <div className="text-base font-bold">
            {fmt(S.eve.why, { n: view.eveRounds, e: failed.errors, s: failed.samples, test: S.test[failed.test] })}
          </div>
        </div>
      )}
      {!failed && ph === "done" && view.keyFinal && (
        <div className="rounded-lg bg-bg-panel p-4 text-center text-xl">
          <div>{S.eve.notCaught}</div>
          <div className="text-base text-fg-muted">{fmt(S.eve.keyMade, { n: view.keyFinal.length })}</div>
        </div>
      )}
      {!failed && ph === "aborted" && view.aborted && (
        <div className="rounded-lg bg-bg-panel p-4 text-center text-xl">{S.abort[view.aborted.reason] ?? view.aborted.reason}</div>
      )}
    </div>
  );
}
