import { useEffect, useState } from "react";
import { chainOf, phase, type RunView } from "../lib/runView";
import { useEventStream } from "../lib/stream";
import type { Bit } from "../lib/types";
import { PROTOCOL_VIEWS } from "../protocols";
import {
  ActorAvatar, BitString, ChainBadge, ControlBitView, fmt, narrate, PxBox, QubitChip, roundFocus, RuleSheet, S,
  Showcase, StationScene, StepChips,
} from "../ui";
import { actorText } from "../ui/ActorAvatar";
import { ConnDot, PausedBadge, pickProtocol, protocolIds, ProtocolSwitch, Rates, useJson } from "./common";
import { lastWith, StartControl, type Status, useViewRound } from "./Party";
import { screenLines, usePartyBeats } from "./pixelBeats";

/** 「現在」大字 + 五個階段 */
export function NowBox({ view, viewer, large = false }: { view: RunView; viewer: "alice" | "bob" | "public"; large?: boolean }) {
  const n = narrate(view, viewer);
  const tone = n.tone === "danger" ? "text-state-danger" : n.tone === "ok" ? "text-state-ok"
    : n.tone === "warn" ? "text-state-warn" : "text-fg-primary";
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <StepChips step={n.step} large={large} />
      <div className="flex items-baseline gap-3">
        <span className={`shrink-0 font-pixel-zh ${large ? "text-2xl" : "text-xl"} ${actorText(n.actor)}`}>▶ {S.px.now}</span>
        <h2 key={n.title} className={`anim-pop font-pixel-zh leading-tight ${large ? "text-5xl" : "text-3xl"} ${tone}`}>{n.title}</h2>
      </div>
      {/* 固定兩行高:說明長短不同時,下面的動畫不會跟著跳 */}
      <p className={`min-h-[2.6em] font-pixel-zh leading-snug ${n.tone === "danger" ? "text-state-danger" : "text-fg-muted"} ${large ? "text-xl" : "text-lg"} line-clamp-2`}>{n.detail}</p>
    </div>
  );
}

/** 這一輪自己這一側的細節(上半部右邊) */
function RoundFacts({ view, role, chained, focus = null }: { view: RunView; role: "alice" | "bob"; chained: boolean; focus?: number | null }) {
  const r = (focus ? view.rounds[focus - 1] : null) ?? lastWith(view.rounds, role) ?? view.rounds[view.currentRound - 1] ?? null;
  const s = r?.[role] ?? null;
  const handles = role === "alice" ? r?.aliceHandles : r?.bobHandles;
  const mine: Bit[] = view.rounds.flatMap((x) => x[role]?.bits ?? []);
  const cell = "flex flex-col gap-1";
  const label = "text-sm text-fg-muted";
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-3 xl:grid-cols-3">
      <div className={cell}>
        <span className={label}>{S.story.thisRound} #{r?.round ?? "—"}</span>
        <span className="flex flex-wrap gap-1.5">
          {handles?.length ? handles.map((h) => <QubitChip key={h} handle={h} side={role} collapsed={!!s?.outcome} />)
            : <span className="font-mono text-fg-faint">—</span>}
        </span>
      </div>
      <div className={cell}><span className={label}>{S.chain.label}</span><ChainBadge chain={r ? chainOf(r, role) : null} full /></div>
      {chained && (
        <div className={cell}><span className={label}>{S.field.controlBit}</span>
          <ControlBitView from={s?.control_bit ?? null} to={s?.next_bit ?? null} /></div>
      )}
      <div className={cell}><span className={label}>{S.field.matrix}</span>
        <span className="font-mono text-xl font-bold">{s?.matrix?.label ?? "—"}</span></div>
      <div className={cell}><span className={label}>{S.field.outcome}</span><BitString bits={s?.outcome ?? null} tiles /></div>
      <div className={cell}><span className={label}>{S.field.bits}</span><BitString bits={s?.bits ?? null} tiles /></div>
      <div className={`${cell} col-span-full`}>
        <span className={label}>{S.px.myBits}({mine.length})</span>
        <BitString bits={mine.length ? mine : null} group={8} max={96} />
      </div>
    </div>
  );
}

/** Alice / Bob 的 8-bit 版面:上半部 panel、下半部動畫 */
export function PartyPixel({ role, onDashboard }: { role: "alice" | "bob"; onDashboard: () => void }) {
  const { view, online } = useEventStream(role);
  const status = useJson<Status>("/api/status", 2000);
  const ids = protocolIds(status?.protocols);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => setPicked(null), [status?.selected]);
  const chosen = picked ?? status?.selected ?? view.protocol ?? (ids.includes("cluster_dual_chain") ? "cluster_dual_chain" : ids[0] ?? "cluster_dual_chain");
  const onPick = (id: string) => { setPicked(id); void pickProtocol(id); };
  const running = !!status?.running;
  const pid = view.started ? view.protocol ?? chosen : chosen;
  const pv = PROTOCOL_VIEWS[pid];
  const chained = pv?.chained ?? true;
  const title = view.started && view.protocol === chosen ? view.started.spec.display_name_zh
    : role === "alice" ? PROTOCOL_VIEWS[chosen]?.name ?? S.app : view.started?.spec.display_name_zh ?? S.app;
  const n = view.started?.params.rounds_n ?? 0;
  const [show, setShow] = useState(false);
  const [sheet, setSheet] = useState(false);
  const viewing = useViewRound(status, view.runId, view.paused);
  const { beat, mail } = usePartyBeats(view, role, viewing.round);
  const scr = screenLines(view, role);
  const focus = lastWith(view.rounds, role);
  const transmitting = phase(view) === "transmit";

  return (
    <div className="flex h-full flex-col gap-3 p-3 pb-12">
      <header className="glass flex flex-wrap items-center gap-x-5 gap-y-1 rounded-lg px-5 py-2.5 shadow-panel">
        <ActorAvatar actor={role} size="lg" onClick={() => setShow(true)} label={fmt(S.show.open, { who: S.role[role] })} />
        <Showcase open={show} viewer={role} onClose={() => setShow(false)} />
        <span className="h-8 w-px bg-line" aria-hidden />
        <span className="flex flex-col leading-tight">
          {role === "alice" && ids.length > 1
            ? <ProtocolSwitch ids={ids} chosen={chosen} title={title} locked={running} onPick={onPick} />
            : <span className="text-xl font-bold">{title}</span>}
          <span className="font-mono text-sm text-fg-faint">{view.runId ?? S.header.idle}</span>
        </span>
        {n > 0 && <span className="rounded-full border border-accent/50 bg-accent/10 px-3 py-0.5 font-mono text-accent">{fmt(S.header.round, { i: view.currentRound, n })}</span>}
        {view.paused && <PausedBadge />}
        {viewing.round && <span className="font-pixel-zh text-lg text-state-warn">{fmt(S.control.viewing, { i: viewing.round })}</span>}
        <ConnDot online={online} />
        {role === "alice" && <StartControl status={status} transmitting={transmitting} protocol={chosen}
                                           latest={view.currentRound} viewing={viewing} />}
        <button type="button" title={S.px.viewHint} onClick={onDashboard}
                className={`${role === "alice" ? "" : "ml-auto"} rounded-full border border-line px-3 py-0.5 text-sm text-fg-muted hover:text-fg-primary`}>
          {S.px.viewDash}
        </button>
      </header>

      <PxBox className="grid shrink-0 grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-6 px-6 py-5">
        <div className="flex min-w-0 flex-col gap-4">
          <NowBox view={view} viewer={role} />
          <Rates view={view} />
        </div>
        <RoundFacts view={view} role={role} chained={chained} focus={viewing.round} />
      </PxBox>

      <PxBox className="min-h-0 flex-1 overflow-hidden">
        <StationScene side={role} beat={beat} mail={mail} lines={scr.lines} tone={scr.tone} />
      </PxBox>

      <RuleSheet fixed open={sheet} onToggle={() => setSheet((x) => !x)} protocol={pid} rules={chained}
                 focus={roundFocus(focus?.[role] ?? null, role)}
                 nowLabel={fmt(S.sheet.nowRound, { i: focus?.round ?? "—" })} />
    </div>
  );
}
