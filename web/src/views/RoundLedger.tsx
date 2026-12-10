import type { ReactNode } from "react";
import type { RoundView, RunView } from "../lib/runView";
import type { Bit } from "../lib/types";
import { fmt, PxBox, S } from "../ui";

/**
 * 監控畫面的「每一輪位元對照」:一輪一欄,由上而下是鏈別(KEY ■ / CHECK ◆)、Bob 的位元、Alice 解出來的位元、
 * 一不一致(✓ / ✗);Eve 動過的那一欄整欄框紅。觀眾不用懂公式,看得出「Eve 動過的輪,兩邊的位元就對不上」。
 *
 * 位元與鏈別來自 teach 串流(只給 Channel 本機,契約 §5 v0.9.2,和「這一輪在做什麼」同一份資料);
 * 公開串流只有公布後的鏈別與 Eve 標記,位元那兩列畫成「·」。
 * 輪數多(出金鑰模式)時一欄放不下位元,改成每輪一個小格子 + 一致 / 不一致的總數。
 */
const L = S.ledger;
const DETAIL_MAX = 24;

type Verdict = "same" | "diff" | null;

const str = (b: Bit[] | null | undefined) => (b && b.length ? b.map((x) => x ?? "?").join("") : null);

function verdictOf(r: RoundView | undefined): Verdict {
  const a = str(r?.alice?.bits);
  const b = str(r?.bob?.bits);
  if (!a || !b) return null;
  return a === b ? "same" : "diff";
}

function chainOfRound(r: RoundView | undefined, teach: boolean): string | null {
  if (!r) return null;
  return (teach ? r.bob?.chain : null) ?? r.publicChain;
}

const eveHit = (r: RoundView | undefined) => !!r?.tapped && r.tapped.action !== "pass";

/** 鏈別記號:顏色 + 形狀(KEY 方塊、CHECK 菱形),色盲也分得出來 */
function ChainMark({ chain, tag }: { chain: string | null; tag: string | null }) {
  if (!tag) return <Shape chain={chain} size="h-6 w-6" />;
  return (
    <span className="inline-flex items-center gap-1">
      <Shape chain={chain} size="h-5 w-5" />
      <span className={`font-sans ${tag === L.tagKept ? "font-bold text-chain-key" : "text-fg-muted"}`}>{tag}</span>
    </span>
  );
}

/** disclose.key_sample 的公開輪號(後端放在事件 extra.indices);還沒公布就是 null */
function sampledRounds(view: RunView): Set<number> | null {
  for (let k = view.announcements.length - 1; k >= 0; k--) {
    const a = view.announcements[k];
    if (a.kind !== "disclose.key_sample") continue;
    const idx = (a.extra as Record<string, unknown> | undefined)?.indices;
    return Array.isArray(idx) ? new Set(idx.filter((x): x is number => typeof x === "number")) : null;
  }
  return null;
}

/** 用方塊畫:字型裡的 ■ ◆ 太小,投影看不清楚 */
function Shape({ chain, size }: { chain: string | null; size: string }) {
  if (chain === "KEY") return <span aria-label="KEY" className={`inline-block ${size} rounded-[2px] bg-chain-key align-middle`} />;
  if (chain === "CHECK") return <span aria-label="CHECK" className={`inline-block ${size} rotate-45 scale-[0.8] rounded-[2px] bg-chain-check align-middle`} />;
  return <span className={`inline-block ${size} scale-[0.3] rounded-full bg-fg-faint align-middle`} />;
}

export function RoundLedger({ view, here, teach, chained, children, onSelect }: {
  view: RunView;
  /** 亮起來的那一欄(下面說明的那一輪) */
  here: number | null;
  teach: boolean; chained: boolean;
  /** 放在對照表下面(監控畫面放「這一輪在做什麼」) */
  children?: ReactNode;
  /** 點一欄 = 回看那一輪(主持人講解用) */
  onSelect?: (round: number) => void;
}) {
  const n = view.started?.params.rounds_n ?? 0;
  const key = chained ? L.key : L.keyFlat;
  const check = chained ? L.check : L.checkFlat;
  const slots = Array.from({ length: n }, (_, i) => view.rounds[i]);
  const verdicts = slots.map(verdictOf);
  const same = verdicts.filter((v) => v === "same").length;
  // Alice 公布 KEY 抽樣後才知道:抽到的輪公開比對,沒抽到的 KEY 輪留下當金鑰
  const sampled = sampledRounds(view);
  const diff = verdicts.filter((v) => v === "diff").length;

  const header = (
    <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
      <span className="font-bold">{L.title}</span>
      <span className="font-mono">{n ? fmt(L.progress, { i: view.currentRound, n }) : "—"}</span>
      <span className={view.eveRounds ? "font-bold text-state-danger" : "text-fg-muted"}>
        {fmt(L.eve, { n: view.eveRounds })}
      </span>
      {teach && (same + diff > 0) && (
        <span>
          <span className="text-state-ok">{fmt(L.same, { n: same })}</span>
          <span className="text-fg-faint"> · </span>
          <span className={diff ? "font-bold text-state-danger" : "text-fg-muted"}>{fmt(L.diff, { n: diff })}</span>
        </span>
      )}
      <span className="ml-auto text-fg-muted">
        <Shape chain="KEY" size="h-5 w-5" /> {sampled ? (chained ? L.keySampled : L.keySampledFlat) : key}
        <span className="mx-3 text-fg-faint">·</span>
        <Shape chain="CHECK" size="h-5 w-5" /> {check}
      </span>
    </div>
  );

  if (!n) {
    return (
      <PxBox className="flex shrink-0 flex-col gap-2 px-8 py-3">
        {header}
        <span className="text-fg-muted">{L.idle}</span>
      </PxBox>
    );
  }

  if (n > DETAIL_MAX) {
    // 大樣本:每輪一個小格子(顏色 + 形狀 = 鏈別,紅 = 不一致或 Eve 動過)
    return (
      <PxBox className="flex shrink-0 flex-col gap-2 px-8 py-3">
        {header}
        <div className="flex flex-wrap gap-[2px]" aria-hidden>
          {slots.map((r, i) => {
            const c = chainOfRound(r, teach);
            const v = verdicts[i];
            const bad = v === "diff" || eveHit(r);
            const fill = !r?.sent ? "bg-bg-raised" : c === "KEY" ? "bg-chain-key"
              : c === "CHECK" ? "bg-chain-check rotate-45 scale-75" : "bg-fg-faint";
            // 公布抽樣後:抽到的 KEY 輪變淡,留下當金鑰的保持亮色
            const dim = sampled && c === "KEY" && sampled.has(i + 1) ? "opacity-35" : "";
            return <span key={i} className={`h-2.5 w-2.5 ${fill} ${dim} ${bad ? "outline outline-2 outline-state-danger" : ""}`} />;
          })}
        </div>
        <span className="text-fg-muted">{L.bigHint}{sampled ? L.bigSampled : ""}</span>
        {children && <div className="mt-1 border-t-2 border-line pt-3">{children}</div>}
      </PxBox>
    );
  }

  const label = "pr-4 text-right whitespace-nowrap";
  return (
    <PxBox className="flex shrink-0 flex-col gap-2 px-8 py-3">
      {header}
      <div className="grid items-center gap-x-1 font-mono leading-none"
           style={{ gridTemplateColumns: `auto repeat(${n}, minmax(0, 1fr))` }}>
        {/* 第 1 列:鏈別 */}
        <span className={`${label} font-sans text-fg-muted`}>{chained ? L.rowChain : L.rowChainFlat}</span>
        {slots.map((r, i) => (
          <Col key={`c${i}`} r={r} here={here === i + 1} onClick={onSelect && r?.sent ? () => onSelect(i + 1) : undefined} pos="top"><ChainMark chain={chainOfRound(r, teach)} tag={sampled && chainOfRound(r, teach) === "KEY" ? (sampled.has(i + 1) ? L.tagSampled : L.tagKept) : null} /></Col>
        ))}
        {/* 第 2 列:Bob */}
        <span className={`${label} font-sans font-bold text-actor-bob`}>Bob</span>
        {slots.map((r, i) => (
          <Col key={`b${i}`} r={r} here={here === i + 1} onClick={onSelect && r?.sent ? () => onSelect(i + 1) : undefined} pos="mid">
            {teach ? str(r?.bob?.bits) ?? <span className="text-fg-faint">·</span> : <span className="text-fg-faint">·</span>}
          </Col>
        ))}
        {/* 第 3 列:Alice */}
        <span className={`${label} font-sans font-bold text-actor-alice`}>Alice</span>
        {slots.map((r, i) => (
          <Col key={`a${i}`} r={r} here={here === i + 1} onClick={onSelect && r?.sent ? () => onSelect(i + 1) : undefined} pos="mid">
            {teach ? str(r?.alice?.bits) ?? <span className="text-fg-faint">·</span> : <span className="text-fg-faint">·</span>}
          </Col>
        ))}
        {/* 第 4 列:一致嗎 */}
        <span className={`${label} font-sans text-fg-muted`}>{L.rowMatch}</span>
        {slots.map((r, i) => {
          const v = verdicts[i];
          return (
            <Col key={`v${i}`} r={r} here={here === i + 1} onClick={onSelect && r?.sent ? () => onSelect(i + 1) : undefined} pos="bottom">
              {v === "same" ? <span className="text-[36px] text-state-ok">✓</span>
                : v === "diff" ? <span className="anim-pop inline-block text-[36px] font-bold text-state-danger">✗</span>
                  : <span className="text-fg-faint">·</span>}
            </Col>
          );
        })}
      </div>
      {children && <div className="mt-1 border-t-2 border-line pt-3">{children}</div>}
    </PxBox>
  );
}

/** 一格;同一輪的四格疊成一欄:Eve 動過 → 整欄紅框,現在這一輪 → 整欄亮底 */
function Col({ r, here, pos, children, onClick }: {
  r: RoundView | undefined; here: boolean; pos: "top" | "mid" | "bottom"; children: ReactNode; onClick?: () => void;
}) {
  const eve = eveHit(r);
  const edge = eve ? "border-state-danger" : "border-transparent";
  const sides = `border-x-[3px] ${pos === "top" ? "border-t-[3px] rounded-t-md" : pos === "bottom" ? "border-b-[3px] rounded-b-md" : ""}`;
  const bg = here ? "bg-accent/20" : eve ? "bg-state-danger/10" : r?.sent ? "" : "opacity-40";
  return (
    <span className={`${sides} ${edge} ${bg} py-1 text-center ${onClick ? "cursor-pointer hover:bg-accent/10" : ""}`}
          onClick={onClick} title={onClick && r ? fmt(L.pick, { i: r.round }) : undefined}>{children}</span>
  );
}
