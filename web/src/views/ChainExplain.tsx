import type { ReactNode } from "react";
import type { RoundView, RunView } from "../lib/runView";
import type { Bit } from "../lib/types";
import { fmt, PxBox, S } from "../ui";

/**
 * 監控畫面的逐步說明(鏈式協定):這一輪 Bob 的鏈、control bit s、打哪個閘、量到什麼、新的 s,
 * 以及 Alice 解碼時查哪張 R 表、結果跟 Bob 一不一樣。
 * 資料來自 teach 串流(只給 Channel 本機,契約 §5 v0.9.2);拿不到(公開串流)就只說明看不到。
 */
const T = S.teach;
const SUB = ["₀", "₁"];

/** 閘的標籤 → H 打在第幾顆(H⊗I = 第一顆、I⊗H = 第二顆) */
function hOn(label: string | undefined, side: "A" | "B"): string {
  return label === "H⊗I" ? `q${side}1` : label === "I⊗H" ? `q${side}2` : "?";
}
const bits = (b: Bit[] | null | undefined) => (b ? b.map((x) => x ?? "?").join("") : "—");

export function lastMeasured(rounds: RoundView[], who: "alice" | "bob"): RoundView | null {
  for (let i = rounds.length - 1; i >= 0; i--) if (rounds[i][who]?.outcome) return rounds[i];
  return null;
}

export function Val({ children, tone = "accent" }: { children: ReactNode; tone?: "accent" | "ok" | "danger" }) {
  const c = tone === "ok" ? "border-state-ok text-state-ok" : tone === "danger" ? "border-state-danger text-state-danger"
    : "border-accent text-accent";
  return <span className={`rounded-md border-2 ${c} px-2 font-mono text-4xl font-bold leading-tight`}>{children}</span>;
}
export const Arrow = () => <span className="text-fg-faint">→</span>;

/** 這一輪是哪一輪(回看某一輪就說明那一輪;否則跟著最新的:Alice 解碼階段看 Alice 最新的一輪,傳輸階段看 Bob 最新的一輪) */
export function explainedRound(view: RunView, focus: number | null): RoundView | null {
  return (focus ? view.rounds[focus - 1] : null) ?? lastMeasured(view.rounds, "alice") ?? lastMeasured(view.rounds, "bob");
}

/** bare:不畫外框、標題縮成左邊一塊(放在位元對照的框裡,上面高亮的那一欄就是這一輪) */
export function ChainExplain({ view, focus, teach, bare = false }: { view: RunView; focus: number | null; teach: boolean; bare?: boolean }) {
  const box = (className: string, children: ReactNode) =>
    bare ? <div className={className}>{children}</div> : <PxBox className={`shrink-0 px-8 py-4 ${className}`}>{children}</PxBox>;
  if (!teach) {
    return box("text-fg-muted", T.publicOnly);
  }
  const r = explainedRound(view, focus);
  const b = r?.bob;
  if (!r || !b?.outcome) {
    return box("text-fg-muted", `${T.title}:${T.waiting}`);
  }
  const a = r.alice;
  const tapped = r.tapped && r.tapped.action !== "pass";
  const key = b.chain === "KEY";
  const sameAsBob = a?.bits && b.bits && a.bits.join("") === b.bits.join("");
  const [b1, b2] = b.outcome;
  const pill = (
    <span className={`whitespace-nowrap rounded-full border-2 px-4 font-mono font-bold ${key
      ? "border-chain-key bg-chain-key/10 text-chain-key" : "border-dashed border-chain-check bg-chain-check/10 text-chain-check"}`}>
      {fmt(T.chain, { c: b.chain ?? "?" })}
    </span>
  );
  const evePill = tapped && <span className="whitespace-nowrap rounded-full border-2 border-state-danger px-4 font-bold text-state-danger">{T.eve}</span>;
  return (
    box(bare ? "grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-8 gap-y-2" : "flex flex-col gap-3", <>
      {bare ? (
        // Eve 有沒有動過看上面那一欄的紅框就好,這裡只留輪次與鏈別
        <div className="row-span-2 flex flex-col items-start gap-2 self-stretch justify-center border-r-2 border-line pr-8">
          <span className="whitespace-nowrap font-mono text-4xl font-bold">▲ {fmt(T.round, { i: r.round })}</span>
          {pill}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <span className="font-bold">{T.title}</span>
          <span className="font-mono text-4xl font-bold">{fmt(T.round, { i: r.round })}</span>
          {pill}{evePill}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="w-28 font-bold text-actor-bob">Bob</span>
        <span>s =</span><Val>{b.control_bit ?? "?"}</Val><Arrow />
        <span className="font-mono">{b.matrix?.label ?? "?"}</span>
        <span className="text-fg-muted">({fmt(T.hOn, { q: hOn(b.matrix?.label, "B") })})</span><Arrow />
        <span>{T.measure}</span><Val>{bits(b.outcome)}</Val><Arrow />
        <span>{T.newS} = {b1 ?? "?"}⊕{b2 ?? "?"} =</span><Val>{b.next_bit ?? "?"}</Val>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="w-28 font-bold text-actor-alice">Alice</span>
        {a?.outcome ? (<>
          <span>s =</span><Val>{a.control_bit ?? "?"}</Val><Arrow />
          <span className="font-mono">{a.matrix?.label ?? "?"}</span>
          <span className="text-fg-muted">({fmt(T.hOn, { q: hOn(a.matrix?.label, "A") })})</span><Arrow />
          <span>{T.measure}</span><Val>{bits(a.outcome)}</Val><Arrow />
          <span>{fmt(T.lookup, { s: SUB[a.control_bit ?? 0] })}</span><Val tone={sameAsBob ? "ok" : "danger"}>{bits(a.bits)}</Val>
          <span className={`font-bold ${sameAsBob ? "text-state-ok" : "text-state-danger"}`}>{sameAsBob ? T.same : T.diff}</span>
        </>) : <span className="text-fg-muted">{T.aliceWait}</span>}
      </div>
    </>)
  );
}
