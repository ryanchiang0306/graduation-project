import type { PacketTapped } from "../lib/types";
import { S } from "./strings";

/** 封包從 Alice 飛到 Bob。key 換掉就重播一次動畫(150–400ms,尊重 reduced-motion)。 */
export function PacketFlight({ seq, round, tapped }: { seq: number; round: number; tapped: PacketTapped | null }) {
  const eve = tapped && tapped.action !== "pass";
  return (
    <div className="flex flex-col gap-1">
      <div className="relative h-4 w-full">
        <div className="absolute inset-x-0 top-1/2 h-0.5 bg-line" />
        {seq > 0 && (
          <span key={seq} className={`anim-packet absolute top-0 h-3.5 w-3.5 rounded-full ${eve ? "bg-actor-eve" : "bg-accent"}`} />
        )}
      </div>
      <div className="flex justify-between text-sm text-fg-muted">
        <span>{S.role.alice}</span>
        <span className="font-mono">{round > 0 ? `#${round}` : ""}{eve ? ` · ${S.tap.mark}` : ""}</span>
        <span>{S.role.bob}</span>
      </div>
    </div>
  );
}
