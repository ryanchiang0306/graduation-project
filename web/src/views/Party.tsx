import { useEffect, useRef, useState } from "react";
import { PROTOCOL_VIEWS } from "../protocols";
import { chainOf, phase, type RoundView } from "../lib/runView";
import { useEventStream } from "../lib/stream";
import type { Bit } from "../lib/types";
import {
  ActorAvatar, BitString, ChainBadge, ControlBitView, DensityMatrixView, EventLog, fmt,
  MatrixView, PacketFlight, PacketInspector, Panel, Showcase, PanelSection, QuantumStory, QubitChip, RoundTimeline, S, Shell, StatTile,
  roundFocus, RuleSheet, STORY_PACE_MS, useReducedMotion,
} from "../ui";
import { ConnDot, PausedBadge, Rates, ResultTiles, useJson } from "./common";

type Pace = { delay_ms: number; paused: boolean };
type Status = { role: string; running: boolean; progress: number; protocols: string[];
                last: { status: string; reason: string | null; key_length: number } | null;
                pace: Pace | null };

/** 值變了不立刻換,距離上次換至少隔 holdMs;中間跳過的值直接略過,永遠追到最新 */
function usePaced<T>(latest: T, holdMs: number): T {
  const [shown, setShown] = useState(latest);
  const lastSwap = useRef(0);
  useEffect(() => {
    if (Object.is(latest, shown)) return;
    const wait = Math.max(0, lastSwap.current + holdMs - Date.now());
    const t = window.setTimeout(() => { lastSwap.current = Date.now(); setShown(latest); }, wait);
    return () => window.clearTimeout(t);
  }, [latest, shown, holdMs]);
  return shown;
}

function lastWith(rounds: RoundView[], who: "alice" | "bob"): RoundView | null {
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
      <PanelSection label={S.chain.label}><ChainBadge chain={s?.chain ?? r?.publicChain ?? null} full /></PanelSection>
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

/** Alice 畫面上方的協定名稱:點下去選協定(執行中鎖住,Bob 自動跟著 Alice 的選擇) */
function ProtocolSwitch({ ids, chosen, title, locked, onPick }: {
  ids: string[]; chosen: string; title: string; locked: boolean; onPick: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  useEffect(() => { if (locked) setOpen(false); }, [locked]);
  return (
    <div ref={box} className="relative">
      <button type="button" aria-haspopup="listbox" aria-expanded={open} disabled={locked}
              title={locked ? S.header.switchLocked : S.header.switchHint}
              className="group flex items-center gap-2 rounded-md px-1 text-left text-xl font-bold hover:text-accent disabled:cursor-default disabled:hover:text-fg-primary"
              onClick={() => setOpen((x) => !x)}>
        {title}
        {!locked && <span aria-hidden className="text-base text-fg-faint group-hover:text-accent">▾</span>}
      </button>
      {open && (
        <ul role="listbox" aria-label={S.header.switchTitle}
            className="glass absolute left-0 top-full z-30 mt-1 flex min-w-72 flex-col gap-1 rounded-lg border border-line p-1.5 shadow-panel">
          {ids.map((id) => (
            <li key={id} role="option" aria-selected={id === chosen}>
              <button type="button"
                      className={`w-full rounded-md px-3 py-2 text-left text-base ${id === chosen ? "bg-accent/15 font-bold text-accent" : "hover:bg-bg-raised"}`}
                      onClick={() => { onPick(id); setOpen(false); }}>
                {PROTOCOL_VIEWS[id]?.name ?? id}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StartControl({ status, transmitting, protocol }: { status: Status | null; transmitting: boolean; protocol: string }) {
  const [n, setN] = useState("1024");
  const [delay, setDelay] = useState<number>(S.control.speeds[1].ms);
  // 伺服器目前的節奏:POST 回應立刻更新,輪詢 /api/status 補上別的分頁改的
  const [live, setLive] = useState<Pace | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const running = !!status?.running;
  useEffect(() => { if (status?.pace) setLive(status.pace); }, [status?.pace?.delay_ms, status?.pace?.paused]);
  const shownDelay = running && live ? live.delay_ms : delay;
  const paused = transmitting && !!live?.paused;

  const start = async () => {
    setErr(null);
    const r = await fetch("/api/run", { method: "POST", headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({ protocol, rounds_n: Number(n), delay_ms: delay }) });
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

  return (
    <div className="ml-auto flex items-center gap-2">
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
              onClick={() => void pace({ paused: !paused })}>
        <span aria-hidden className="mr-1.5">{paused ? "▶" : "❚❚"}</span>{paused ? S.control.resume : S.control.pause}
      </button>
      <button className="btn-primary rounded-md px-5 py-1.5 font-bold disabled:opacity-50"
              disabled={running || !n} onClick={start}>
        {running ? S.control.running : S.control.start}
      </button>
      {err && <span className="text-sm text-state-danger">{err}</span>}
    </div>
  );
}

export function Party({ role }: { role: "alice" | "bob" }) {
  const { view, online } = useEventStream(role);
  const reduced = useReducedMotion();
  const status = useJson<Status>("/api/status", 2000);
  // Alice 選的協定:沒選過就跟著最近一次 run,再不然用協定 A
  const ids = (status?.protocols ?? []).filter((id) => id in PROTOCOL_VIEWS)
    .sort((x, y) => PROTOCOL_VIEWS[x].name.localeCompare(PROTOCOL_VIEWS[y].name));
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = picked ?? view.protocol ?? (ids.includes("cluster_dual_chain") ? "cluster_dual_chain" : ids[0] ?? "cluster_dual_chain");
  const running = !!status?.running;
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
  const [sheet, setSheet] = useState(false);
  const pin = pinned && pinned <= view.rounds.length ? view.rounds[pinned - 1] : null;
  const aliceFocus = pin ?? lastWith(view.rounds, "alice") ?? cur;
  const bobFocus = pin ?? lastWith(view.rounds, "bob") ?? cur;
  // 跟隨最新一輪時放慢換輪節奏,讓每一次塌縮都演得完(中間的輪次點時間軸還是看得到)
  const liveNo = usePaced((role === "alice" ? aliceFocus : bobFocus)?.round ?? null, reduced ? 0 : STORY_PACE_MS);
  const storyFocus = pin ?? (liveNo ? view.rounds[liveNo - 1] ?? null : null);
  const mine: Bit[] = view.rounds.flatMap((r) => r[role]?.bits ?? []);
  const sheetRound = role === "alice" ? aliceFocus : bobFocus;

  return (
    // 底部留出抽屜把手的高度
    <div className="h-full pb-9">
    <Shell
      header={<>
        <ActorAvatar actor={role} size="lg" onClick={() => setShow(true)} label={fmt(S.show.open, { who: S.role[role] })} />
        <Showcase open={show} viewer={role} onClose={() => setShow(false)} />
        <span className="h-8 w-px bg-line" aria-hidden />
        <span className="flex flex-col leading-tight">
          {role === "alice" && ids.length > 1
            ? <ProtocolSwitch ids={ids} chosen={chosen} title={title} locked={running} onPick={setPicked} />
            : <span className="text-xl font-bold">{title}</span>}
          <span className="font-mono text-sm text-fg-faint">{view.runId ?? S.header.idle}</span>
        </span>
        {n > 0 && <span className="rounded-full border border-accent/50 bg-accent/10 px-3 py-0.5 font-mono text-accent">{fmt(S.header.round, { i: view.currentRound, n })}</span>}
        {view.paused && <PausedBadge />}
        <ConnDot online={online} />
        {role === "alice" && <StartControl status={status} transmitting={phase(view) === "transmit"} protocol={chosen} />}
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
    {chained && <RuleSheet fixed open={sheet} onToggle={() => setSheet((x) => !x)}
               focus={roundFocus(sheetRound?.[role] ?? null, role)}
               nowLabel={fmt(S.sheet.nowRound, { i: sheetRound?.round ?? "—" })} />}
    </div>
  );
}
