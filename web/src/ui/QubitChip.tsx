import { S } from "./strings";

export function QubitChip({ handle, side, collapsed = false }: {
  handle: string; side: "alice" | "bob"; collapsed?: boolean;
}) {
  const border = side === "alice" ? "border-actor-alice" : "border-actor-bob";
  return (
    <span key={collapsed ? "c" : "f"}
          className={`inline-flex items-center gap-1 rounded-full border ${border} px-2.5 font-mono text-sm ${collapsed ? "anim-collapse bg-bg-raised" : ""}`}
          title={collapsed ? S.field.collapsed : S.field.fresh}>
      {handle}{collapsed && <span aria-hidden className="text-fg-muted">✓</span>}
    </span>
  );
}
