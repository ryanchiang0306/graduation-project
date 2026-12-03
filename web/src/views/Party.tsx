import { useState } from "react";
import { PROTOCOL_VIEWS } from "../protocols";
import { chainOf, type RoundView } from "../lib/runView";
import { useEventStream } from "../lib/stream";
import type { Bit } from "../lib/types";
import {
  ActorAvatar, BitString, ChainBadge, ControlBitView, DensityMatrixView, EventLog, fmt,
  MatrixView, PacketFlight, Panel, PanelSection, QubitChip, RoundTimeline, S, Shell, StatTile,
} from "../ui";
import { ConnDot, Rates, ResultTiles, useJson } from "./common";

type Status = { role: string; running: boolean; progress: number; protocols: string[];
                last: { status: string; reason: string | null; key_length: number } | null };

function lastWith(rounds: RoundView[], who: "alice" | "bob"): RoundView | null {
  for (let i = rounds.length - 1; i >= 0; i--) if (rounds[i][who]) return rounds[i];
  return null;
}

function SideDetail({ r, who }: { r: RoundView | null; who: "alice" | "bob" }) {
  const s = r?.[who] ?? null;
  return (
    <>
      <PanelSection label={`${S.header.run} #${r?.round ?? "—"} · ${S.field.handles}`}>
        <div className="flex flex-wrap gap-2">
          {(who === "alice" ? r?.aliceHandles : r?.bobHandles)?.map((h) => (
            <QubitChip key={h} handle={h} side={who} collapsed={!!s?.outcome} />
          )) ?? "—"}
        </div>
      </PanelSection>
      <PanelSection label="chain">
        <ChainBadge chain={s?.chain ?? r?.publicChain ?? null} full />
      </PanelSection>
      <PanelSection label={S.field.controlBit}>
        <ControlBitView from={s?.control_bit ?? null} to={s?.next_bit ?? null} />
      </PanelSection>
      <PanelSection label={S.field.matrix}><MatrixView gate={s?.matrix ?? null} /></PanelSection>
      <PanelSection label={S.field.outcome}><BitString bits={s?.outcome ?? null} /></PanelSection>
      <PanelSection label={S.field.bits}><BitString bits={s?.bits ?? null} /></PanelSection>
    </>
  );
}

function StartControl({ status }: { status: Status | null }) {
  const [n, setN] = useState("1024");
  const [err, setErr] = useState<string | null>(null);
  const start = async () => {
    setErr(null);
    const r = await fetch("/api/run", { method: "POST", headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({ rounds_n: Number(n) }) });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) setErr(body.error ?? S.control.busy);
  };
  return (
    <div className="ml-auto flex items-center gap-2">
      <label className="text-sm text-fg-muted" htmlFor="rounds">{S.control.rounds}</label>
      <input id="rounds" className="w-24 rounded-sm bg-bg-raised px-2 py-1 font-mono" inputMode="numeric"
             value={n} onChange={(e) => setN(e.target.value.replace(/\D/g, ""))} />
      <button className="rounded-md bg-accent px-4 py-1 font-bold text-bg-base disabled:opacity-50"
              disabled={status?.running || !n} onClick={start}>
        {status?.running ? S.control.running : S.control.start}
      </button>
      {err && <span className="text-sm text-state-danger">{err}</span>}
    </div>
  );
}

export function Party({ role }: { role: "alice" | "bob" }) {
  const { view, online } = useEventStream(role);
  const status = useJson<Status>("/api/status", 2000);
  const pv = view.protocol ? PROTOCOL_VIEWS[view.protocol] : undefined;
  const n = view.started?.params.rounds_n ?? 0;
  const cur = view.rounds[view.currentRound - 1] ?? null;
  const aliceFocus = lastWith(view.rounds, "alice") ?? cur;
  const bobFocus = lastWith(view.rounds, "bob") ?? cur;
  const mine: Bit[] = view.rounds.flatMap((r) => r[role]?.bits ?? []);

  return (
    <Shell
      header={<>
        <ActorAvatar actor={role} size="lg" />
        <span className="text-xl font-bold">{view.started?.spec.display_name_zh ?? S.app}</span>
        <span className="font-mono text-fg-muted">{view.runId ?? S.header.idle}</span>
        {n > 0 && <span className="font-mono">{fmt(S.header.round, { i: view.currentRound, n })}</span>}
        <ConnDot online={online} />
        {role === "alice" && <StartControl status={status} />}
      </>}
      alice={
        <Panel title={S.panel.alice} accent="alice">
          {pv?.resourceCard?.()}
          <SideDetail r={aliceFocus} who="alice" />
          {role === "alice" && mine.length > 0 && (
            <PanelSection label={S.field.bits}><BitString bits={mine} group={8} /></PanelSection>
          )}
        </Panel>
      }
      channel={
        <Panel title={S.panel.channel} accent="eve">
          <PacketFlight seq={view.lastSentSeq} round={view.currentRound} tapped={cur?.tapped ?? null} />
          <PanelSection label={S.field.publicRho}><DensityMatrixView rho={cur?.publicRho ?? null} label="ρ_B" /></PanelSection>
          <StatTile label={S.tap.mark} value={view.eveRounds} tone={view.eveRounds ? "danger" : "default"} />
          {pv?.announcements?.(view)}
          <ResultTiles view={view} />
        </Panel>
      }
      bob={
        <Panel title={S.panel.bob} accent="bob">
          <SideDetail r={bobFocus} who="bob" />
          {role === "bob" && mine.length > 0 && (
            <PanelSection label={S.field.bits}><BitString bits={mine} group={8} /></PanelSection>
          )}
        </Panel>
      }
      timeline={<RoundTimeline rounds={view.rounds} current={view.currentRound} chainOf={(r) => chainOf(r, role)} />}
      log={<EventLog events={view.log} defaultOpen />}
      rates={<>
        <Rates view={view} />
        {status?.last && <div className="text-sm text-fg-muted">{S.control.lastKey}:{status.last.key_length}</div>}
      </>}
    />
  );
}
