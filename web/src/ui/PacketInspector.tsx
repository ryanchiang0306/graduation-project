import { useEffect, useRef } from "react";
import type { RoundView } from "../lib/runView";
import { DensityMatrixView } from "./MatrixView";
import { PanelSection } from "./Panel";
import { QubitChip } from "./QubitChip";
import { fmt, S } from "./strings";

/**
 * 「打開封包」:暫停時看通道上真正傳的東西。
 * 只用 packet.sent / round.prepared / packet.tapped 事件裡本來就有的公開欄位,
 * 讓觀眾親眼看到封包裡只有 handle 與 ρ = I/4,沒有態向量(ADR-001)。
 */
export function PacketInspector({ open, onClose, round, runId, protocol }: {
  open: boolean; onClose: () => void; round: RoundView | null; runId: string | null; protocol: string | null;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const p = round?.packet ?? null;
  const tap = round?.tapped ?? null;
  const tapText = !tap ? S.packet.eveNone
    : tap.action === "pass" ? S.tap.passed
    : tap.action === "block" ? S.tap.blocked
    : `${S.tap.measured}(${tap.basis ?? "?"})`;
  // 與 Channel 上傳的 QPacket 同樣的欄位(時間戳省略)
  const raw = round && p ? {
    v: 1, type: "qpacket", run_id: runId, protocol, resource: round.resource, round: round.round,
    handles: p.handles, gates_applied: p.gates, public_rho: round.publicRho,
  } : null;

  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}
            aria-labelledby="packet-title"
            className="m-auto w-[min(44rem,94vw)] max-h-[90vh] overflow-auto rounded-lg border border-line bg-bg-panel p-0 text-fg-primary shadow-glow backdrop:bg-bg-base/75">
      {round && p && (
        <div key={round.round} className="anim-pop flex flex-col gap-5 p-6">
          <header className="flex items-start gap-3">
            <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-actor-eve/15 font-display text-xl font-bold text-actor-eve">◇</span>
            <div className="flex flex-col gap-1">
              <h2 id="packet-title" className="text-gradient font-display text-2xl font-bold">{fmt(S.packet.title, { i: round.round })}</h2>
              <p className="m-0 text-fg-muted">{S.packet.lead}</p>
            </div>
            <button type="button" onClick={onClose} aria-label={S.packet.close}
                    className="ml-auto rounded-full border border-line px-3 py-1 text-sm text-fg-muted hover:text-fg-primary">✕</button>
          </header>

          <section className="flex flex-col gap-2">
            <h3 className="m-0 text-sm font-bold text-fg-muted">{S.packet.envelope}</h3>
            <div className="flex flex-col gap-2 rounded-md border border-line bg-bg-base/60 p-4">
              <PanelSection label={S.packet.runId}><span className="font-mono text-sm">{runId ?? "—"}</span></PanelSection>
              <PanelSection label={S.packet.protocol}><span className="font-mono">{protocol ?? "—"}</span></PanelSection>
              <PanelSection label={S.packet.resource}><span className="font-mono">{round.resource ?? "—"}</span></PanelSection>
              <PanelSection label={S.packet.round}><span className="font-mono">#{round.round}</span></PanelSection>
            </div>
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="m-0 text-sm font-bold text-fg-muted">{S.packet.payload}</h3>
            <div className="flex flex-col gap-3 rounded-md border border-accent/40 bg-accent/5 p-4">
              <PanelSection label={S.packet.handles}>
                <div className="flex flex-col gap-1.5">
                  {/* 封包裡的 handle 一定是送給 Bob 的那幾顆(packet.sent 的定義) */}
                  <span className="flex flex-wrap gap-1.5">{p.handles.map((h) => <QubitChip key={h} handle={h} side="bob" />)}</span>
                  <span className="text-sm text-fg-muted">{S.packet.handlesNote}</span>
                </div>
              </PanelSection>
              <PanelSection label={S.packet.gates}>
                <span className="flex flex-wrap gap-1.5">
                  {p.gates.length ? p.gates.map((g, i) => (
                    <span key={i} className="rounded-md border border-line bg-bg-raised px-2 py-0.5 font-mono font-bold">{g.label}</span>
                  )) : <span className="font-mono text-fg-faint">—</span>}
                </span>
              </PanelSection>
              <PanelSection label={S.packet.rho}>
                <div className="flex flex-col gap-1.5">
                  <DensityMatrixView rho={round.publicRho} label="ρ_B" />
                  <span className="text-sm text-fg-muted">{S.packet.rhoNote}</span>
                </div>
              </PanelSection>
            </div>
          </section>

          <section className="flex flex-col gap-2 rounded-md border border-dashed border-state-warn/60 p-4">
            <h3 className="m-0 text-sm font-bold text-state-warn">{S.packet.missing}</h3>
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
              {S.packet.missingItems.map((m) => (
                <li key={m} className="rounded-full border border-line px-3 py-0.5 text-fg-muted line-through decoration-state-warn">{m}</li>
              ))}
            </ul>
            <p className="m-0 text-sm text-fg-muted">{S.packet.missingNote}</p>
          </section>

          <PanelSection label={S.packet.eve}>
            <span className={tap && tap.action !== "pass" ? "font-bold text-state-danger" : "text-fg-muted"}>{tapText}</span>
          </PanelSection>

          <details className="text-sm">
            <summary className="cursor-pointer text-fg-muted hover:text-fg-primary">{S.packet.raw}</summary>
            <pre className="mt-2 max-h-64 overflow-auto rounded-md border border-line bg-bg-base/80 p-3 font-mono text-sm">{JSON.stringify(raw, null, 2)}</pre>
          </details>
        </div>
      )}
    </dialog>
  );
}
