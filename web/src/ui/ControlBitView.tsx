import type { Bit } from "../lib/types";
import { S } from "./strings";

export function ControlBitView({ from, to, name = "s" }: { from: Bit | null; to?: Bit | null; name?: string }) {
  return (
    <span className="inline-flex items-baseline gap-2 font-mono text-lg" title={S.field.controlBit}>
      <span className="text-fg-muted">{name} =</span>
      <span className="font-bold">{from ?? "?"}</span>
      {to !== undefined && (<><span className="text-fg-faint">→</span><span className="font-bold text-accent">{to ?? "?"}</span></>)}
    </span>
  );
}
