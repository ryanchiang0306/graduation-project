import { Fragment, type ReactNode } from "react";
import {
  applyLast, branches, commonMagnitude, formatMagnitude, formatProb, productNames, terms, type Vec,
} from "../lib/qstate";
import type { RoundView } from "../lib/runView";
import type { Complex } from "../lib/types";
import { ControlBitView } from "./ControlBitView";
import { fmt, S } from "./strings";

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

function Step({ title, children, tone = "default" }: {
  title: string; children: ReactNode; tone?: "default" | "danger" | "faint";
}) {
  const border = tone === "danger" ? "border-state-danger" : "border-line";
  return (
    <section className={`flex flex-col gap-1 border-l-4 ${border} pl-3 ${tone === "faint" ? "opacity-60" : ""}`}>
      <div className="font-bold">{title}</div>
      {children}
    </section>
  );
}

function Note({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "danger" }) {
  return <div className={`text-sm ${tone === "danger" ? "text-state-danger" : "text-fg-muted"}`}>{children}</div>;
}

/**
 * 一輪的完整故事:Alice 製備 → 通道 → Bob 套閘 → Bob 測量塌縮 → Alice 解碼。
 * 只用這個畫面本來就收得到的資料;看不到的步驟直接說看不到。
 */
export function QuantumStory({ resource, round, viewer }: {
  resource: QResource; round: RoundView | null; viewer: "alice" | "bob";
}) {
  if (!round || !round.sent) return <Note>{S.story.none}</Note>;
  const { amplitudes, nQubits, keep } = resource;
  const sent = nQubits - keep;
  const eve = round.tapped?.action ?? "pass";
  const bob = round.bob;
  const alice = round.alice;
  const gate = bob?.matrix?.matrix ?? null;
  const after = gate ? applyLast(amplitudes, gate) : null;
  const rows = after ? branches(after, sent) : [];
  const got = bob?.outcome ?? null;
  const hit = got ? rows.find((r) => r.outcome.join("") === got.join("")) ?? null : null;

  return (
    <div className="flex flex-col gap-3">
      <Step title={S.story.s1}>
        <div><span className="mr-2 font-mono font-bold">{resource.label} =</span>
          <KetSum state={amplitudes} nQubits={nQubits} keep={keep} /></div>
        <Note>{fmt(S.story.s1note, { keep, sent })}</Note>
      </Step>

      <Step title={S.story.s2} tone={eve === "pass" ? "default" : "danger"}>
        <Note>{fmt(S.story.s2note, { sent, d: 1 << sent })}</Note>
        {eve === "measure_resend" && <Note tone="danger">{S.story.s2eve}</Note>}
        {eve === "block" && <Note tone="danger">{S.story.s2block}</Note>}
      </Step>

      {viewer === "alice" && !bob?.matrix ? (
        <Step title={`${S.story.s3} · ${S.story.s4}`} tone="faint"><Note>{S.story.privateBob}</Note></Step>
      ) : !gate ? (
        <Step title={S.story.s3} tone="faint"><Note>{eve === "block" ? "—" : S.story.waitBob}</Note></Step>
      ) : (
        <>
          <Step title={S.story.s3}>
            <Note>{fmt(S.story.s3note, { s: bob?.control_bit ?? "?", gate: bob?.matrix?.label ?? "?" })}</Note>
            <div className="grid grid-cols-[auto_auto_1fr] items-baseline gap-x-3 gap-y-1">
              <span className="text-sm text-fg-muted">{S.story.colBob}</span>
              <span className="text-sm text-fg-muted">{S.story.colProb}</span>
              <span className="text-sm text-fg-muted">{S.story.colAlice}</span>
              {rows.map((r) => {
                const on = r === hit;
                const cls = on ? "rounded-sm bg-bg-raised" : got ? "opacity-40" : "";
                return (
                  <Fragment key={`${round.round}-${r.outcome.join("")}`}>
                    <span className={`${cls} ${on ? "anim-collapse" : ""} px-1 font-mono text-lg text-actor-bob`}>
                      |{r.outcome.join("")}⟩
                    </span>
                    <span className={`${cls} px-1 font-mono`}>{formatProb(r.prob)}</span>
                    <span className={`${cls} px-1`}><AliceState state={r.rest} /></span>
                  </Fragment>
                );
              })}
            </div>
          </Step>
          <Step title={S.story.s4} tone={eve === "measure_resend" ? "danger" : "default"}>
            {got && eve === "measure_resend" && <Note tone="danger">{fmt(S.story.s4eve, { b: got.join("") })}</Note>}
            {got && eve !== "measure_resend" && hit && (
              <div className="flex flex-col gap-1">
                <Note>{fmt(S.story.s4note, { b: got.join("") })}</Note>
                <AliceState state={hit.rest} />
              </div>
            )}
            {bob?.next_bit != null && (
              <span className="inline-flex items-center gap-2 text-sm text-fg-muted">
                {S.story.s4next}<ControlBitView from={bob.control_bit} to={bob.next_bit} />
              </span>
            )}
          </Step>
        </>
      )}

      {viewer === "bob" && !alice?.matrix ? (
        <Step title={S.story.s5} tone="faint"><Note>{S.story.privateAlice}</Note></Step>
      ) : !alice?.matrix ? (
        <Step title={S.story.s5} tone="faint"><Note>{S.story.waitAlice}</Note></Step>
      ) : (
        <Step title={S.story.s5}>
          <Note>{S.story.s5note}</Note>
          <div className="flex flex-wrap items-baseline gap-x-2">
            <ControlBitView from={alice.control_bit} />
            <span className="font-mono text-lg">
              {fmt(S.story.s5line, { gate: alice.matrix.label, a: (alice.outcome ?? []).join("") || "?",
                                     k: (alice.bits ?? []).join("") || "?" })}
            </span>
          </div>
        </Step>
      )}

      <Note>{S.story.ideal}</Note>
    </div>
  );
}
