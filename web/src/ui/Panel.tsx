import type { ReactNode } from "react";

// 標題左邊的圖示方塊:角色色 15% 底 + 角色色字
const ICON = {
  alice: "bg-actor-alice/15 text-actor-alice", bob: "bg-actor-bob/15 text-actor-bob",
  eve: "bg-actor-eve/15 text-actor-eve", accent: "bg-accent/15 text-accent",
} as const;
const GLYPH = { alice: "A", bob: "B", eve: "◇", accent: "•" } as const;

export function Panel({ title, accent, aside, children, className = "" }: {
  title: ReactNode; accent?: keyof typeof ICON; aside?: ReactNode; children: ReactNode; className?: string;
}) {
  const a = accent ?? "accent";
  return (
    <section className={`glass flex min-h-0 flex-col rounded-lg shadow-panel ${className}`}>
      <header className="flex items-center gap-3 px-5 pb-2 pt-4">
        <span aria-hidden className={`flex h-8 w-8 items-center justify-center rounded-md font-display font-bold ${ICON[a]}`}>{GLYPH[a]}</span>
        <span className="font-display text-lg font-bold">{title}</span>
        {aside && <span className="ml-auto">{aside}</span>}
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto px-5 pb-5 pt-2">{children}</div>
    </section>
  );
}

/** 一列「標籤 — 值」。標籤固定寬度靠左,值靠右對齊成一欄 */
export function PanelSection({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] items-center gap-3 border-b border-line/50 pb-2.5 last:border-b-0">
      <div className="text-sm text-fg-muted">{label}</div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function StatTile({ label, value, tone = "default", big = false }: {
  label: ReactNode; value: ReactNode; tone?: "default" | "ok" | "warn" | "danger"; big?: boolean;
}) {
  const color = tone === "ok" ? "text-state-ok" : tone === "warn" ? "text-state-warn"
    : tone === "danger" ? "text-state-danger" : "text-fg-primary";
  const edge = tone === "ok" ? "border-state-ok/50" : tone === "warn" ? "border-state-warn/50"
    : tone === "danger" ? "border-state-danger/50" : "border-line";
  return (
    <div className={`rounded-md border ${edge} bg-bg-raised/60 ${big ? "px-5 py-4" : "px-4 py-2.5"}`}>
      <div className={`${big ? "text-base" : "text-sm"} text-fg-muted`}>{label}</div>
      <div className={`font-display font-bold ${big ? "text-2xl" : "text-xl"} ${color}`}>{value}</div>
    </div>
  );
}
