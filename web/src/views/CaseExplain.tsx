import type { Bit } from "../lib/types";
import type { RunView } from "../lib/runView";
import { fmt, S } from "../ui";
import { Arrow, explainedRound, Val } from "./ChainExplain";

/**
 * 監控畫面的逐步說明(案例表協定,非鏈式):這一輪 Bob 隨機選了什麼閘、量到什麼;
 * Alice 依 Bob 公布的操作查表 3.1,自己做什麼、量到什麼、換算出 Bob 的兩位元,跟 Bob 一不一樣。
 * 放在位元對照的框裡(上面亮起來的那一欄就是這一輪)。資料同 ChainExplain:teach 串流,只給 Channel 本機。
 */
const T = S.teach;
const C = S.proto.case_chart;
const bits = (b: Bit[] | null | undefined) => (b ? b.map((x) => x ?? "?").join("") : "—");

/** Φ+/Φ−/Ψ+/Ψ− ← Alice 在 Bell 量測後量到的 (c3, c4) */
const BELL: Record<string, string> = { "00": "Φ+", "10": "Φ−", "01": "Ψ+", "11": "Ψ−" };

export function CaseExplain({ view, focus, teach }: { view: RunView; focus: number | null; teach: boolean }) {
  if (!teach) return <div className="text-fg-muted">{T.publicOnly}</div>;
  const r = explainedRound(view, focus);
  const b = r?.bob;
  if (!r || !b?.outcome) return <div className="text-fg-muted">{T.title}:{T.waiting}</div>;
  const a = r.alice;
  const op = b.matrix?.label ?? "?";
  const row = C.rows.find((x) => x.bob === op);
  const bell = op === "H⊗H" && a?.outcome ? BELL[bits(a.outcome)] : null;
  const same = a?.bits && b.bits && a.bits.join("") === b.bits.join("");
  const key = b.chain === "KEY";
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-8 gap-y-2">
      <div className="row-span-2 flex flex-col items-start justify-center gap-2 self-stretch border-r-2 border-line pr-8">
        <span className="whitespace-nowrap font-mono text-4xl font-bold">▲ {fmt(T.round, { i: r.round })}</span>
        <span className={`whitespace-nowrap rounded-full border-2 px-4 font-bold ${key
          ? "border-chain-key bg-chain-key/10 text-chain-key" : "border-dashed border-chain-check bg-chain-check/10 text-chain-check"}`}>
          {key ? S.ledger.keyFlatShort : S.ledger.checkFlatShort}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="w-28 font-bold text-actor-bob">Bob</span>
        <span>{T.caseRandom}</span><span className="font-mono font-bold">{op}</span><Arrow />
        <span>{T.measure}</span><Val>{bits(b.outcome)}</Val>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="w-28 font-bold text-actor-alice">Alice</span>
        {a?.outcome ? (<>
          <span>{T.caseLookup}</span>
          <span className="font-mono font-bold">{bell ? T.caseS3H : a.matrix?.label ?? "?"}</span><Arrow />
          {bell ? <><span>{T.caseBell}</span><Val>{bell}</Val></> : <><span>{T.measure}</span><Val>{bits(a.outcome)}</Val></>}<Arrow />
          <span className="text-fg-muted">{row?.rule}</span><Arrow />
          <Val tone={same ? "ok" : "danger"}>{bits(a.bits)}</Val>
          <span className={`font-bold ${same ? "text-state-ok" : "text-state-danger"}`}>{same ? T.same : T.diff}</span>
        </>) : <span className="text-fg-muted">{T.caseWait}</span>}
      </div>
    </div>
  );
}
