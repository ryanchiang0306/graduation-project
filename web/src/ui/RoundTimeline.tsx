import { memo, useCallback, useLayoutEffect, useRef } from "react";
import type { RoundView } from "../lib/runView";
import { S } from "./strings";

/**
 * 每輪一格:顏色 + 形狀 = 鏈別,紅框 = Eve 介入,亮框 = 目前輪次。
 * 給了 onSelect 就可以點格子挑一輪來看(selected 那格加粗框)。
 *
 * 1024 輪就是 1024 格:每格是 memo 元件,只有內容變了的那幾格會重畫
 * (RoundView 物件不會被改,沒變的輪次保持同一個物件)。
 */
export function RoundTimeline({ rounds, chainOf, current, large = false, selected = null, onSelect }: {
  rounds: RoundView[]; chainOf: (r: RoundView) => string | null; current: number; large?: boolean;
  selected?: number | null; onSelect?: (round: number) => void;
}) {
  const cell = large && rounds.length <= 64 ? "h-9 w-9" : large ? "h-5 w-5" : rounds.length > 512 ? "h-2.5 w-2.5" : "h-3.5 w-3.5";
  // onSelect 常是每次重畫都新建的函式;包成固定的一個,格子才不會因此全部重畫
  const latest = useRef(onSelect);
  useLayoutEffect(() => { latest.current = onSelect; });
  const select = useCallback((i: number) => latest.current?.(i), []);
  return (
    <div className={`flex flex-wrap ${large && rounds.length <= 64 ? "gap-2" : "gap-0.5"}`} role="list" aria-label={S.panel.timeline}>
      {rounds.map((r) => (
        <Cell key={r.round} r={r} chain={chainOf(r)} cell={cell} large={large} selected={r.round === selected}
              current={r.round === current} onSelect={onSelect ? select : undefined} />
      ))}
    </div>
  );
}

const Cell = memo(function Cell({ r, chain, cell, large, selected, current, onSelect }: {
  r: RoundView; chain: string | null; cell: string; large: boolean; selected: boolean; current: boolean;
  onSelect?: (round: number) => void;
}) {
  const fill = !r.sent ? "bg-bg-raised" : chain === "KEY" ? "bg-chain-key"
    : chain === "CHECK" ? "bg-chain-check rotate-45 scale-75" : "bg-fg-faint";
  const eve = r.tapped && r.tapped.action !== "pass";
  const w = large ? "outline-4 outline-offset-2" : "outline-2 outline-offset-1";
  const ring = selected ? `${w} outline-accent`
    : eve ? `${w} outline-state-danger` : current ? "outline-2 outline-fg-primary" : "";
  const title = `#${r.round}${chain ? ` ${chain}` : ""}${eve ? ` · ${S.tap.mark}` : ""}`;
  const cls = `${cell} ${fill} ${ring} rounded-[1px]`;
  return onSelect && r.sent ? (
    <button type="button" role="listitem" className={`${cls} cursor-pointer`}
            title={title} aria-label={title} aria-pressed={selected}
            onClick={() => onSelect(r.round)} />
  ) : (
    <span role="listitem" className={cls} title={title} />
  );
});
