import { useEffect, useState } from "react";
import { PROTOCOL_VIEWS } from "../protocols";
import { chainOf, type RoundView } from "../lib/runView";
import { useEventStream } from "../lib/stream";
import type { Bit } from "../lib/types";
import {
  ActorAvatar, BitString, ChainBadge, ControlBitView, DensityMatrixView, EventLog, fmt,
  MatrixView, PacketFlight, PacketInspector, Panel, Showcase, PanelSection, QuantumStory, QubitChip, RoundTimeline, S, Shell, StatTile,
  STORY_PACE_MS, usePaced, useReducedMotion,
} from "../ui";
import { PartyPixel } from "./PartyPixel";
import { ConnDot, PausedBadge, protocolIds, Rates, ResultTiles, useJson } from "./common";

export type Pace = { delay_ms: number; paused: boolean; step?: boolean };
export type Status = { role: string; running: boolean; progress: number; protocols: string[];
                last: { status: string; reason: string | null; key_length: number } | null;
                pace: Pace | null; selected?: string | null;
                view?: { run_id: string | null; round: number | null } | null };

/**
 * 暫停時正在回看哪一輪(null = 跟著最新的)。存在 Alice 程式(轉給 Channel,監控畫面跟著看),
 * 按下去先樂觀顯示,等 /api/status 帶回來。
 */
export type ViewRound = { round: number | null; set: (round: number | null) => void };

export function useViewRound(status: Status | null, runId: string | null, paused: boolean): ViewRound {
  const server = status?.view && status.view.run_id === runId ? status.view.round : null;
  const [pending, setPending] = useState<number | null | undefined>(undefined);
  useEffect(() => setPending(undefined), [server]);
  const round = paused ? (pending !== undefined ? pending : server) : null;
  const set = (r: number | null) => {
    setPending(r);
    void fetch("/api/view", { method: "POST", headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ run_id: runId, round: r }) }).catch(() => null);
  };
  return { round, set };
}

export function lastWith(rounds: RoundView[], who: "alice" | "bob"): RoundView | null {
  for (let i = rounds.length - 1; i >= 0; i--) if (rounds[i][who]) return rounds[i];
  return null;
}

function SideDetail({ r, who, chained }: { r: RoundView | null; who: "alice" | "bob"; chained: boolean }) {
  const s = r?.[who] ?? null;
  const handles = who === "alice" ? r?.aliceHandles : r?.bobHandles;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="text-sm font-bold text-fg-muted">{S.story.thisRound} #{r?.round ?? "—"}</span>
        <span className="ml-auto flex flex-wrap gap-1.5">
          {handles?.map((h) => <QubitChip key={h} handle={h} side={who} collapsed={!!s?.outcome} />)}
        </span>
      </div>
      <PanelSection label={chained ? S.chain.label : S.chain.flatLabel}><ChainBadge chain={s?.chain ?? r?.publicChain ?? null} full flat={!chained} /></PanelSection>
      {chained && (
        <PanelSection label={S.field.controlBit}>
          <ControlBitView from={s?.control_bit ?? null} to={s?.next_bit ?? null} />
        </PanelSection>
      )}
      <PanelSection label={S.field.matrix}>
        {s?.matrix ? (
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-2">
              <span className="rounded-md border border-line bg-bg-raised px-2 py-0.5 font-mono text-lg font-bold">{s.matrix.label}</span>
              <span className="text-sm text-fg-faint group-open:hidden">{S.story.showMatrix}</span>
            </summary>
            <div className="mt-2"><MatrixView gate={s.matrix} /></div>
          </details>
        ) : <span className="font-mono text-fg-faint">—</span>}
      </PanelSection>
      <PanelSection label={S.field.outcome}><BitString bits={s?.outcome ?? null} tiles /></PanelSection>
      <PanelSection label={S.field.bits}><BitString bits={s?.bits ?? null} tiles /></PanelSection>
    </div>
  );
}

/**
 * Demo 控制列(一鍵模式、輪數、速度、暫停、逐輪、開始)。2026-12-10 起只放在投影的監控畫面:
 * 那邊的 /api/run、/api/pace 由 Channel 轉給 Alice,/api/eve、/api/view 是 Channel 自己的。
 */
export function StartControl({ status, transmitting, protocol, latest = 0, viewing, className = "ml-auto flex items-center gap-2" }: {
  status: Status | null; transmitting: boolean; protocol: string;
  latest?: number;          // 已經送到第幾輪
  viewing?: ViewRound;      // 暫停時回看哪一輪
  className?: string;
}) {
  const [n, setN] = useState("10");
  const [delay, setDelay] = useState<number>(S.control.speeds[1].ms);
  // 伺服器目前的節奏:POST 回應立刻更新,輪詢 /api/status 補上別的分頁改的
  const [live, setLive] = useState<Pace | null>(null);
  const [err, setErr] = useState<string | null>(null);
  // 「初次示範」:開始時就帶暫停,第 1 輪之前就停住,之後每送完一輪停住
  const [stepMode, setStepMode] = useState(false);
  const running = !!status?.running;
  useEffect(() => { if (status?.pace) setLive(status.pace); }, [status?.pace?.delay_ms, status?.pace?.paused]);
  const shownDelay = running && live ? live.delay_ms : delay;
  const paused = transmitting && !!live?.paused;

  const start = async () => {
    setErr(null);
    const r = await fetch("/api/run", { method: "POST", headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({ protocol, rounds_n: Number(n), delay_ms: delay, paused: stepMode }) });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) setErr(body.error ?? S.control.busy);
  };
  const pace = async (change: Partial<Pace>) => {
    setErr(null);
    const r = await fetch("/api/pace", { method: "POST", headers: { "Content-Type": "application/json" },
                                         body: JSON.stringify(change) }).catch(() => null);
    const body = await r?.json().catch(() => ({}));
    if (r?.ok && body?.pace) setLive(body.pace);
    else if (r && (r.status === 404 || r.status === 405)) setErr(S.control.paceOld);  // 還在跑舊版後端
    else setErr(body?.error ?? S.control.paceFailed);
  };
  // 速度隨時可以換:沒在跑就是下次開始用的速度,在跑就立刻生效
  const pick = (ms: number) => { setDelay(ms); if (running) void pace({ delay_ms: ms }); };
  // 一鍵模式:輪數 + 速度 + Eve 開關一次設好(不會自動開始,主持人按「開始」)
  const mode = async (rounds: string, ms: number, eve: boolean, step = false) => {
    setErr(null);
    setN(rounds);
    setDelay(ms);
    setStepMode(step);
    const r = await fetch("/api/eve", { method: "POST", headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({ enabled: eve }) }).catch(() => null);
    if (!r?.ok) setErr(S.control.modeFailed);
  };
  const togglePause = () => {
    if (paused) viewing?.set(null);     // 繼續就回到最新
    void pace({ paused: !paused });
  };
  const at = viewing?.round ?? latest;
  const prev = () => { if (viewing && at > 1) viewing.set(at - 1); };
  const next = () => {
    if (viewing?.round != null && viewing.round < latest) {
      viewing.set(viewing.round + 1 >= latest ? null : viewing.round + 1);
    } else {
      viewing?.set(null);
      void pace({ step: true });   // 已經在最新一輪:真的多送一輪
    }
  };
  const slow = S.control.speeds[S.control.speeds.length - 1].ms;
  const fast = S.control.speeds[0].ms;

  return (
    <div className={className}>
      <span className="text-sm text-fg-muted">{S.control.modes}</span>
      <button type="button" disabled={running} aria-pressed={stepMode} title={S.control.modeFirstHint}
              className={`rounded-full border px-3 py-0.5 text-sm font-bold disabled:opacity-40 ${
                stepMode ? "border-accent bg-accent/20 text-accent" : "border-line text-fg-muted hover:text-fg-primary"}`}
              onClick={() => void mode("8", S.control.speeds[1].ms, true, true)}>{S.control.modeFirst}</button>
      <button type="button" disabled={running} title={S.control.modeTeachHint}
              className="rounded-full border border-line px-3 py-0.5 text-sm font-bold text-fg-muted hover:text-fg-primary disabled:opacity-40"
              onClick={() => void mode("16", slow, true)}>{S.control.modeTeach}</button>
      <button type="button" disabled={running} title={S.control.modeKeyHint}
              className="mr-2 rounded-full border border-line px-3 py-0.5 text-sm font-bold text-fg-muted hover:text-fg-primary disabled:opacity-40"
              onClick={() => void mode("1024", fast, false)}>{S.control.modeKey}</button>
      <label className="text-sm text-fg-muted" htmlFor="rounds">{S.control.rounds}</label>
      <input id="rounds" className="w-24 rounded-md border border-line bg-bg-base/60 px-3 py-1 font-mono focus:border-accent focus:outline-none disabled:opacity-50" inputMode="numeric"
             value={n} disabled={running} onChange={(e) => setN(e.target.value.replace(/\D/g, ""))} />
      <span className="ml-2 text-sm text-fg-muted">{S.control.speed}</span>
      <div role="radiogroup" aria-label={S.control.speed} className="flex rounded-full border border-line bg-bg-base/60 p-0.5">
        {S.control.speeds.map((sp) => (
          <button key={sp.ms} type="button" role="radio" aria-checked={shownDelay === sp.ms}
                  className={`rounded-full px-3 py-0.5 text-sm ${shownDelay === sp.ms ? "bg-accent/20 font-bold text-accent" : "text-fg-muted hover:text-fg-primary"}`}
                  onClick={() => pick(sp.ms)}>{sp.label}</button>
        ))}
      </div>
      <button type="button" aria-pressed={paused} disabled={!transmitting}
              className={`min-w-20 rounded-full border px-4 py-1 text-sm font-bold disabled:opacity-40 ${
                paused ? "border-state-warn bg-state-warn/15 text-state-warn" : "border-line text-fg-muted hover:text-fg-primary"}`}
              onClick={togglePause}>
        <span aria-hidden className="mr-1.5">{paused ? "▶" : "❚❚"}</span>{paused ? S.control.resume : S.control.pause}
      </button>
      {paused && viewing && (
        <span className="flex items-center gap-1" title={S.control.stepHint}>
          <button type="button" disabled={at <= 1}
                  className="rounded-full border border-line px-3 py-1 text-sm font-bold text-fg-muted hover:text-fg-primary disabled:opacity-40"
                  onClick={prev}><span aria-hidden className="mr-1">◀</span>{S.control.prevRound}</button>
          <span className="min-w-24 text-center font-mono text-sm text-state-warn">{latest === 0 ? S.control.roundNone : fmt(S.control.roundOf, { i: at, n: latest })}</span>
          <button type="button"
                  className="rounded-full border border-line px-3 py-1 text-sm font-bold text-fg-muted hover:text-fg-primary"
                  onClick={next}>{S.control.nextRound}<span aria-hidden className="ml-1">▶</span></button>
        </span>
      )}
      <button className="btn-primary rounded-md px-5 py-1.5 font-bold disabled:opacity-50"
              disabled={running || !n} onClick={start}>
        {running ? S.control.running : S.control.start}
      </button>
      {err && <span className="text-sm text-state-danger">{err}</span>}
    </div>
  );
}

const VIEW_KEY = "lqkd.partyView";

/** Alice / Bob 畫面:預設 8-bit 動畫版面,可切回詳細儀表板(記在 localStorage) */
export function Party({ role }: { role: "alice" | "bob" }) {
  const [mode, setMode] = useState<"pixel" | "dash">(() => {
    try { return localStorage.getItem(VIEW_KEY) === "dash" ? "dash" : "pixel"; } catch { return "pixel"; }
  });
  const pick = (m: "pixel" | "dash") => {
    setMode(m);
    try { localStorage.setItem(VIEW_KEY, m); } catch { /* 私密模式 */ }
  };
  return (
    <>
      {mode === "pixel"
        ? <PartyPixel role={role} onDashboard={() => pick("dash")} />
        : <PartyDashboard role={role} onPixel={() => pick("pixel")} />}
    </>
  );
}

function PartyDashboard({ role, onPixel }: { role: "alice" | "bob"; onPixel: () => void }) {
  const { view, online } = useEventStream(role);
  const reduced = useReducedMotion();
  const status = useJson<Status>("/api/status", 2000);
  // Alice 選的協定:沒選過就跟著最近一次 run,再不然用協定 A
  const ids = protocolIds(status?.protocols);
  // 選擇存在 Channel(Stage 投影畫面也能切換);點了先樂觀顯示,等 /api/status 帶回新值
  const chosen = status?.selected ?? view.protocol ?? (ids.includes("cluster_dual_chain") ? "cluster_dual_chain" : ids[0] ?? "cluster_dual_chain");
  const pv = PROTOCOL_VIEWS[view.started ? view.protocol ?? chosen : chosen];
  const chained = pv?.chained ?? true;
  const title = view.started && view.protocol === chosen ? view.started.spec.display_name_zh
    : role === "alice" ? PROTOCOL_VIEWS[chosen]?.name ?? S.app : view.started?.spec.display_name_zh ?? S.app;
  const n = view.started?.params.rounds_n ?? 0;
  const cur = view.rounds[view.currentRound - 1] ?? null;
  // 點時間軸可以鎖定一輪;沒鎖定就跟著最新的進度走
  const [pinned, setPinned] = useState<number | null>(null);
  useEffect(() => setPinned(null), [view.runId]);
  // 暫停時可以打開最新的封包看
  const [inspect, setInspect] = useState(false);
  // 點左上角的 A / B:全螢幕待機展示
  const [show, setShow] = useState(false);
  // 底部抽屜:論文的規則與表;表 1 亮出「現在看的這一輪」對應的那一列
  const pin = pinned && pinned <= view.rounds.length ? view.rounds[pinned - 1] : null;
  const aliceFocus = pin ?? lastWith(view.rounds, "alice") ?? cur;
  const bobFocus = pin ?? lastWith(view.rounds, "bob") ?? cur;
  // 跟隨最新一輪時放慢換輪節奏,讓每一次塌縮都演得完(中間的輪次點時間軸還是看得到)
  const liveNo = usePaced((role === "alice" ? aliceFocus : bobFocus)?.round ?? null, reduced ? 0 : STORY_PACE_MS);
  const storyFocus = pin ?? (liveNo ? view.rounds[liveNo - 1] ?? null : null);
  const mine: Bit[] = view.rounds.flatMap((r) => r[role]?.bits ?? []);

  return (
    // 底部留出抽屜把手的高度
    <div className="h-full pb-9">
    <Shell
      header={<>
        <ActorAvatar actor={role} size="lg" onClick={() => setShow(true)} label={fmt(S.show.open, { who: S.role[role] })} />
        <Showcase open={show} viewer={role} onClose={() => setShow(false)} />
        <span className="h-8 w-px bg-line" aria-hidden />
        <span className="flex flex-col leading-tight">
          <span className="text-xl font-bold">{title}</span>
          <span className="font-mono text-sm text-fg-faint">{view.runId ?? S.header.idle}</span>
        </span>
        {n > 0 && <span className="rounded-full border border-accent/50 bg-accent/10 px-3 py-0.5 font-mono text-accent">{fmt(S.header.round, { i: view.currentRound, n })}</span>}
        {view.paused && <PausedBadge />}
        <ConnDot online={online} />
        {role === "alice" && <span className="ml-auto text-sm text-fg-faint">{S.control.onMonitor}</span>}
        <button type="button" title={S.px.viewHint} onClick={onPixel}
                className={`${role === "alice" ? "" : "ml-auto"} rounded-full border border-line px-3 py-0.5 text-sm text-fg-muted hover:text-fg-primary`}>
          {S.px.viewPixel}
        </button>
      </>}
      alice={
        <Panel title={S.panel.alice} accent="alice">
          {!pv?.resource && pv?.resourceCard?.()}
          <SideDetail r={aliceFocus} who="alice" chained={chained} />
          {role === "alice" && mine.length > 0 && (
            <div className="flex flex-col gap-1"><span className="text-sm text-fg-muted">{S.story.myBits}</span><BitString bits={mine} group={8} /></div>
          )}
        </Panel>
      }
      channel={
        <Panel title={S.panel.channel} accent="eve">
          <PacketFlight seq={view.lastSentSeq} round={view.currentRound} tapped={cur?.tapped ?? null} />
          {view.paused && cur?.packet && (
            <div className="anim-pop flex flex-wrap items-center gap-3 rounded-md border border-state-warn/50 bg-state-warn/10 px-4 py-2.5">
              <span className="text-sm text-fg-muted">{S.packet.hint}</span>
              <button type="button" onClick={() => setInspect(true)}
                      className="btn-primary ml-auto rounded-full px-4 py-1 font-bold">
                <span aria-hidden className="mr-1.5">◇</span>{fmt(S.packet.open, { i: cur.round })}
              </button>
            </div>
          )}
          <PacketInspector open={inspect} onClose={() => setInspect(false)} round={cur}
                           runId={view.runId} protocol={view.protocol} />
          {pv?.resource ? (<>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-gradient font-display text-xl font-bold">{fmt(S.story.title, { i: storyFocus?.round ?? "—" })}</span>
              {pin ? (
                <button type="button" className="ml-auto rounded-full border border-accent/60 bg-accent/10 px-3 py-0.5 text-sm text-accent"
                        onClick={() => setPinned(null)}>{S.story.follow}</button>
              ) : <span className="ml-auto text-sm text-fg-faint">{S.story.hint}</span>}
            </div>
            <QuantumStory resource={pv.resource} round={storyFocus} viewer={role} chained={chained} />
            <PanelSection label={S.field.publicRho}><DensityMatrixView rho={storyFocus?.publicRho ?? null} label="ρ_B" /></PanelSection>
          </>) : (
            <PanelSection label={S.field.publicRho}><DensityMatrixView rho={cur?.publicRho ?? null} label="ρ_B" /></PanelSection>
          )}
          <StatTile label={S.tap.mark} value={view.eveRounds} tone={view.eveRounds ? "danger" : "default"} />
          {pv?.announcements?.(view)}
          <ResultTiles view={view} />
        </Panel>
      }
      bob={
        <Panel title={S.panel.bob} accent="bob">
          <SideDetail r={bobFocus} who="bob" chained={chained} />
          {role === "bob" && mine.length > 0 && (
            <div className="flex flex-col gap-1"><span className="text-sm text-fg-muted">{S.story.myBits}</span><BitString bits={mine} group={8} /></div>
          )}
        </Panel>
      }
      timeline={<RoundTimeline large={n <= 128} rounds={view.rounds} current={view.currentRound} chainOf={(r) => chainOf(r, role)}
                               selected={pinned} onSelect={(i) => setPinned(i === pinned ? null : i)} />}
      log={<EventLog events={view.log} defaultOpen />}
      rates={<>
        <Rates view={view} />
        {status?.last && <div className="text-sm text-fg-muted">{S.control.lastKey}:{status.last.key_length}</div>}
      </>}
    />
    </div>
  );
}
