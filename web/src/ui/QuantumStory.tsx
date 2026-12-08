import { type ReactNode, useLayoutEffect, useState } from "react";
import {
  applyLast, branches, commonMagnitude, formatMagnitude, formatProb, productNames, terms, type Vec,
} from "../lib/qstate";
import type { RoundView } from "../lib/runView";
import type { Complex } from "../lib/types";
import { ControlBitView } from "./ControlBitView";
import { useReducedMotion } from "./motion";
import { fmt, S } from "./strings";

/** 塌縮演出的節奏(ms):先讓四列同時出現 → 掃描 → 塌縮落定 */
const HOLD = 600;
const SWEEP = 450;
/** 一輪的塌縮完整演完所需時間;Party 用它決定「跟隨最新一輪」多久換一次 */
export const STORY_PACE_MS = HOLD + SWEEP + 700 + 700;

type CollapsePhase = "superposed" | "sweep" | "collapsed";

/** 同一輪、同一個結果只演一次;換輪(或點時間軸挑一輪)就重演 */
function useCollapse(key: string, ready: boolean): CollapsePhase {
  const reduced = useReducedMotion();
  const [p, setP] = useState<CollapsePhase>("superposed");
  // layout effect:換輪的第一個畫格就回到疊加,不會先閃出上一輪的塌縮結果
  useLayoutEffect(() => {
    if (!ready) { setP("superposed"); return; }
    if (reduced) { setP("collapsed"); return; }
    setP("superposed");
    const a = window.setTimeout(() => setP("sweep"), HOLD);
    const b = window.setTimeout(() => setP("collapsed"), HOLD + SWEEP);
    return () => { window.clearTimeout(a); window.clearTimeout(b); };
  }, [key, ready, reduced]);
  return p;
}

/** 協定提供的公開資源定義。前 keep 顆給 Alice,其餘送給 Bob。 */
export interface QResource {
  label: string;
  amplitudes: Complex[];
  nQubits: number;
  keep: number;
}

function bin(i: number, n: number): string {
  return i.toString(2).padStart(n, "0");
}

/** 把態寫成 ½(|00⟩|00⟩ + …);Alice 的 qubit 用 Alice 色,Bob 的用 Bob 色 */
function KetSum({ state, nQubits, keep }: { state: Vec; nQubits: number; keep: number }) {
  const mag = commonMagnitude(state);
  const ts = terms(state);
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5 font-mono text-base leading-relaxed">
      {mag !== null && <span>{formatMagnitude(mag)}(</span>}
      {ts.map(({ amp, index }, k) => {
        const neg = amp[0] < 0;
        const sign = neg ? "−" : k > 0 ? "+" : "";
        const bits = bin(index, nQubits);
        return (
          <span key={index} className="whitespace-nowrap">
            {sign && <span className={neg ? "text-amp-neg" : "text-amp-pos"}>{sign} </span>}
            {mag === null && <span>{formatMagnitude(Math.hypot(amp[0], amp[1]))}</span>}
            {keep > 0 && <span className="text-actor-alice">|{bits.slice(0, keep)}⟩</span>}
            {keep < nQubits && <span className="text-actor-bob">|{bits.slice(keep)}⟩</span>}
          </span>
        );
      })}
      {mag !== null && <span>)</span>}
    </span>
  );
}

function AliceState({ state }: { state: Vec }) {
  const n = Math.round(Math.log2(state.length));
  const names = productNames(state);
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      <KetSum state={state} nQubits={n} keep={n} />
      {names && <span className="font-mono text-base text-actor-alice">= {names.join("⊗")}</span>}
    </span>
  );
}

type Tone = "alice" | "bob" | "eve" | "danger" | "faint";
const CIRCLE: Record<Tone, string> = {
  alice: "bg-actor-alice text-bg-base", bob: "bg-actor-bob text-bg-base", eve: "bg-actor-eve text-bg-base",
  danger: "bg-state-danger text-bg-base", faint: "bg-bg-raised text-fg-faint",
};

/** 直式步驟條:編號圓圈(顏色 = 誰在做)+ 連接線 */
function Step({ n, title, tone, last = false, children }: {
  n: number; title: string; tone: Tone; last?: boolean; children: ReactNode;
}) {
  return (
    <li className="relative grid grid-cols-[2rem_1fr] gap-3">
      {!last && <span aria-hidden className="absolute bottom-0 left-4 top-8 w-px bg-line" />}
      <span className={`z-10 flex h-8 w-8 items-center justify-center rounded-full font-mono font-bold ${CIRCLE[tone]}`}>{n}</span>
      <div className={`flex min-w-0 flex-col gap-1.5 ${last ? "" : "pb-5"} ${tone === "faint" ? "opacity-70" : ""}`}>
        <div className={`pt-1 font-bold ${tone === "danger" ? "text-state-danger" : ""}`}>{title}</div>
        {children}
      </div>
    </li>
  );
}

function Note({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "danger" }) {
  return <div className={`text-sm leading-relaxed ${tone === "danger" ? "text-state-danger" : "text-fg-muted"}`}>{children}</div>;
}

function Formula({ children, on = false }: { children: ReactNode; on?: boolean }) {
  return (
    <div className={`rounded-md border px-4 py-2.5 ${on ? "anim-collapse border-accent bg-accent/10 shadow-glow" : "border-line bg-bg-base/60"}`}>
      {children}
    </div>
  );
}

/**
 * 一輪的完整故事:Alice 製備 → 通道 → Bob 套閘 → Bob 測量塌縮 → Alice 解碼。
 * 只用這個畫面本來就收得到的資料;看不到的步驟直接說看不到。
 */
export function QuantumStory({ resource, round, viewer, chained = true }: {
  resource: QResource; round: RoundView | null; viewer: "alice" | "bob";
  /** false:非鍊式協定,沒有 control bit(文字改說「Bob 隨機選」) */
  chained?: boolean;
}) {
  const got = round?.bob?.outcome ?? null;
  const phase = useCollapse(`${round?.round ?? 0}:${got?.join("") ?? ""}`, !!(round?.bob?.matrix && got));
  if (!round || !round.sent) return <Note>{S.story.none}</Note>;
  const { amplitudes, nQubits, keep } = resource;
  const sent = nQubits - keep;
  const eve = round.tapped?.action ?? "pass";
  const bob = round.bob;
  const alice = round.alice;
  const gate = bob?.matrix?.matrix ?? null;
  const after = gate ? applyLast(amplitudes, gate) : null;
  const rows = after ? branches(after, sent) : [];
  const hit = got ? rows.find((r) => r.outcome.join("") === got.join("")) ?? null : null;
  const done = phase === "collapsed";

  const bobPrivate = viewer === "alice" && !bob?.matrix;
  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col">
        <Step n={1} title={S.story.s1} tone="alice">
          <Formula>
            <span className="mr-2 font-mono font-bold">{resource.label} =</span>
            <KetSum state={amplitudes} nQubits={nQubits} keep={keep} />
          </Formula>
          <Note>{fmt(S.story.s1note, { keep, sent })}</Note>
        </Step>

        <Step n={2} title={S.story.s2} tone={eve === "pass" ? "eve" : "danger"}>
          <Note>{fmt(S.story.s2note, { sent, d: 1 << sent })}</Note>
          {eve === "measure_resend" && <Note tone="danger">{S.story.s2eve}</Note>}
          {eve === "block" && <Note tone="danger">{S.story.s2block}</Note>}
        </Step>

        {bobPrivate ? (
          <Step n={3} title={`${S.story.s3} · ${S.story.s4}`} tone="faint"><Note>{S.story.privateBob}</Note></Step>
        ) : !gate ? (
          <Step n={3} title={S.story.s3} tone="faint"><Note>{eve === "block" ? "—" : S.story.waitBob}</Note></Step>
        ) : (
          <>
            <Step n={3} title={S.story.s3} tone="bob">
              <Note>{fmt(chained ? S.story.s3note : S.story.s3noteFlat, { s: bob?.control_bit ?? "?", gate: bob?.matrix?.label ?? "?" })}</Note>
              {/* 分支塌縮:測量前四列同時存在(半透明)→ 掃描線 → 只留測到的那一列 */}
              <div role="table" className="flex flex-col gap-1">
                <div role="row" className="grid grid-cols-[6rem_4.5rem_1fr] gap-2 px-3 text-sm text-fg-muted">
                  <span role="columnheader">{S.story.colBob}</span>
                  <span role="columnheader">{S.story.colProb}</span>
                  <span role="columnheader">{S.story.colAlice}</span>
                </div>
                <div className="relative flex flex-col gap-1">
                  {rows.map((r, i) => {
                    const on = done && r === hit;
                    const off = done && r !== hit;
                    return (
                      <div role="row" key={`${round.round}-${r.outcome.join("")}`}
                           style={{ animationDelay: `${i * 90}ms` }}
                           className={`branch-row grid origin-left grid-cols-[6rem_4.5rem_1fr] items-center gap-2 rounded-md border px-3 py-1 ${
                             on ? "scale-[1.02] border-accent bg-accent/10 shadow-glow"
                               : off ? "-translate-x-2 scale-[.97] border-line bg-bg-base/60 opacity-20"
                               : "border-line bg-bg-base/60 opacity-60"}`}>
                        <span role="cell" className="font-mono text-lg font-bold text-actor-bob">|{r.outcome.join("")}⟩</span>
                        <span role="cell" className="font-mono">{formatProb(r.prob)}</span>
                        <span role="cell"><AliceState state={r.rest} /></span>
                      </div>
                    );
                  })}
                  {phase === "sweep" && (
                    <span aria-hidden className="anim-sweep pointer-events-none absolute inset-x-0 h-0.5 rounded-full bg-actor-bob shadow-glow" />
                  )}
                </div>
              </div>
            </Step>
            <Step n={4} title={S.story.s4} tone={eve === "measure_resend" ? "danger" : "bob"}>
              {got && !done && <Note><span className="anim-waiting">{S.story.measuring}</span></Note>}
              {got && done && eve === "measure_resend" && <Note tone="danger">{fmt(S.story.s4eve, { b: got.join("") })}</Note>}
              {got && done && eve !== "measure_resend" && hit && (<>
                <Note>{fmt(S.story.s4note, { b: got.join("") })}</Note>
                <div className="anim-pop"><Formula on><AliceState state={hit.rest} /></Formula></div>
              </>)}
              {done && bob?.next_bit != null && (
                <span className="inline-flex items-center gap-2 text-sm text-fg-muted">
                  {S.story.s4next}<ControlBitView from={bob.control_bit} to={bob.next_bit} />
                </span>
              )}
            </Step>
          </>
        )}

        {viewer === "bob" && !alice?.matrix ? (
          <Step n={5} title={S.story.s5} tone="faint" last><Note>{S.story.privateAlice}</Note></Step>
        ) : !alice?.matrix ? (
          <Step n={5} title={S.story.s5} tone="faint" last><Note>{S.story.waitAlice}</Note></Step>
        ) : (
          <Step n={5} title={S.story.s5} tone="alice" last>
            <Note>{chained ? S.story.s5note : S.story.s5noteFlat}</Note>
            <Formula>
              <span className="flex flex-wrap items-baseline gap-x-3">
                {chained && <ControlBitView from={alice.control_bit} />}
                <span className="font-mono text-lg">
                  {fmt(S.story.s5line, { gate: alice.matrix.label, a: (alice.outcome ?? []).join("") || "?",
                                         k: (alice.bits ?? []).join("") || "?" })}
                </span>
              </span>
            </Formula>
          </Step>
        )}
      </ol>
      <div className="text-sm text-fg-faint">{S.story.ideal}</div>
    </div>
  );
}
