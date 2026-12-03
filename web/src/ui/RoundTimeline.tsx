import type { RoundView } from "../lib/runView";
import { S } from "./strings";

/** 每輪一格:顏色 + 形狀 = 鏈別,紅框 = Eve 介入,亮框 = 目前輪次 */
export function RoundTimeline({ rounds, chainOf, current, large = false }: {
  rounds: RoundView[]; chainOf: (r: RoundView) => string | null; current: number; large?: boolean;
}) {
  const cell = large ? "h-5 w-5" : rounds.length > 512 ? "h-2.5 w-2.5" : "h-3.5 w-3.5";
  return (
    <div className="flex flex-wrap gap-0.5" role="list" aria-label={S.panel.timeline}>
      {rounds.map((r) => {
        const chain = chainOf(r);
        const fill = !r.sent ? "bg-bg-raised" : chain === "KEY" ? "bg-chain-key"
          : chain === "CHECK" ? "bg-chain-check rotate-45 scale-75" : "bg-fg-faint";
        const eve = r.tapped && r.tapped.action !== "pass";
        const ring = eve ? "outline-2 outline-state-danger" : r.round === current ? "outline-2 outline-fg-primary" : "";
        return (
          <span key={r.round} role="listitem" className={`${cell} ${fill} ${ring} rounded-[1px]`}
                title={`#${r.round}${chain ? ` ${chain}` : ""}${eve ? ` · ${S.tap.mark}` : ""}`} />
        );
      })}
    </div>
  );
}
