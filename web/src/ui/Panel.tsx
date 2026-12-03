import type { ReactNode } from "react";

export function Panel({ title, accent, children, className = "" }: {
  title: ReactNode; accent?: "alice" | "bob" | "eve" | "accent"; children: ReactNode; className?: string;
}) {
  const bar = accent === "alice" ? "border-actor-alice" : accent === "bob" ? "border-actor-bob"
    : accent === "eve" ? "border-actor-eve" : "border-accent";
  return (
    <section className={`flex min-h-0 flex-col rounded-lg bg-bg-panel shadow-panel ${className}`}>
      <header className={`border-t-4 ${bar} rounded-t-lg px-4 py-2 text-lg font-bold`}>{title}</header>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto px-4 pb-4">{children}</div>
    </section>
  );
}

export function PanelSection({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="text-sm text-fg-muted">{label}</div>
      <div>{children}</div>
    </div>
  );
}

export function StatTile({ label, value, tone = "default", big = false }: {
  label: ReactNode; value: ReactNode; tone?: "default" | "ok" | "warn" | "danger"; big?: boolean;
}) {
  const color = tone === "ok" ? "text-state-ok" : tone === "warn" ? "text-state-warn"
    : tone === "danger" ? "text-state-danger" : "text-fg-primary";
  return (
    <div className="rounded-md bg-bg-raised px-3 py-2">
      <div className="text-sm text-fg-muted">{label}</div>
      <div className={`font-mono font-bold ${big ? "text-2xl" : "text-xl"} ${color}`}>{value}</div>
    </div>
  );
}
