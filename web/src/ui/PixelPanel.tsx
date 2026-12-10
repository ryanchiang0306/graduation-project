/**
 * 8-bit 畫面上半部的共用零件:
 * - narrate():把 RunView 翻成「現在在做什麼」的一句大字 + 一句說明(讓觀眾一眼看懂)
 * - <PxBox>:像素粗框(參考 NES.css 的框)
 * - <StepChips>:五個階段,亮出現在這一格
 * 只讀這個畫面本來就收得到的資料;Monitor 用公開串流,所以看不到的東西不會出現。
 */
import type { ReactNode } from "react";
import { phase, type RunView } from "../lib/runView";
import { percent } from "../lib/ratio";
import { fmt, S } from "./strings";

export type Viewer = "alice" | "bob" | "public";

export interface Narration {
  /** 0 準備 · 1 傳送光子 · 2 公布鏈分配 · 3 抽查錯誤率 · 4 後處理 · 金鑰 */
  step: number;
  title: string;
  detail: string;
  tone: "default" | "ok" | "warn" | "danger";
  /** 說明是誰在做(標題前面的小頭像顏色) */
  actor: "alice" | "bob" | "eve" | "system";
}

function progressStep(v: RunView): number {
  if (v.keyFinal || v.post.length) return 4;
  if (v.tests.check || v.tests.key_sample) return 3;
  if (v.chainsPublic) return 2;
  if (v.started) return 1;
  return 0;
}

const who = (a: string) => (a === "alice" || a === "bob" ? S.role[a] : S.role.system);
const other = (a: string) => (a === "alice" ? S.role.bob : a === "bob" ? S.role.alice : "—");

/** chained = false:非鏈式協定(案例表)沒有 control bit,說明改成「Bob 隨機選閘」 */
export function narrate(v: RunView, viewer: Viewer, chained = true): Narration {
  const ph = phase(v);
  const step = progressStep(v);
  if (ph === "aborted" && v.aborted) {
    const caught = v.aborted.reason === "check_threshold_exceeded" || v.aborted.reason === "key_threshold_exceeded";
    return {
      step, tone: "danger", actor: caught ? "eve" : "system",
      title: caught ? S.px.caught : S.px.abortTitle,
      detail: S.abort[v.aborted.reason] ?? v.aborted.reason,
    };
  }
  if (ph === "done" && v.keyFinal) {
    return { step: 4, tone: v.keyFinal.matched ? "ok" : "danger", actor: "system",
             title: v.keyFinal.matched ? S.px.doneTitle : S.result.mismatched,
             detail: fmt(S.px.doneDetail, { n: v.keyFinal.length }) };
  }
  if (ph === "post") {
    const p = v.post[v.post.length - 1];
    return { step: 4, tone: p.ok ? "default" : "danger", actor: p.actor === "bob" ? "bob" : "alice",
             title: fmt(S.px.postTitle, { step: S.post[p.step] }), detail: p.detail };
  }
  if (ph === "test") {
    const a = v.announcements[v.announcements.length - 1];
    const t = v.tests.key_sample ?? v.tests.check;
    const rate = t ? `${t.test === "check" ? S.test.check : S.test.key_sample} ${percent(t.rate)}(${S.test.threshold} ${percent(t.threshold)})` : null;
    return {
      step, tone: t && !t.passed ? "danger" : "default", actor: a?.actor === "bob" ? "bob" : "alice",
      title: a ? fmt(S.px.msgTitle, { from: who(a.actor), to: other(a.actor), summary: a.summary }) : S.px.idle,
      detail: rate ?? S.px.msgDetail,
    };
  }
  if (ph === "transmit") {
    const n = v.started?.params.rounds_n ?? 0;
    const i = v.currentRound;
    const title = fmt(v.paused ? S.px.pausedTitle : S.px.roundTitle, { i, n });
    const cur = v.rounds[i - 1];
    if (viewer === "public") {
      const act = cur?.tapped?.action;
      if (act && act !== "pass") {
        return { step, title, tone: "danger", actor: "eve",
                 detail: fmt(S.px.eveHit, { i, act: act === "block" ? S.tap.block : S.tap.measure }) };
      }
      return { step, title, tone: "default", actor: "alice", detail: chained ? S.px.doMonitor : S.px.doMonitorFlat };
    }
    if (viewer === "alice") return { step, title, tone: "default", actor: "alice", detail: S.px.doAlice };
    // Bob:最近一次自己測量的那一輪
    let mine = null;
    for (let k = v.rounds.length - 1; k >= 0; k--) if (v.rounds[k].bob) { mine = v.rounds[k].bob; break; }
    return {
      step, title, tone: "default", actor: "bob",
      detail: mine?.matrix
        ? fmt(chained ? S.px.doBob : S.px.doBobFlat, { g: mine.matrix.label, b: (mine.outcome ?? []).join("") || "—" })
        : S.px.doBobWait,
    };
  }
  return { step: 0, tone: "default", actor: "alice", title: S.px.idle, detail: viewer === "public" ? S.px.idleDetail : S.header.idle };
}

/** 像素粗框;title 壓在框線上 */
export function PxBox({ title, children, className = "" }: { title?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`px-box ${className}`}>
      {title && <span className="px-box-title text-base text-fg-muted">{title}</span>}
      {children}
    </section>
  );
}

/** 五個階段的格子:做完的填滿、現在的亮起來、還沒到的空心 */
export function StepChips({ step, large = false, flat = false }: { step: number; large?: boolean; flat?: boolean }) {
  const steps = flat ? S.px.stepsFlat : S.px.steps;
  return (
    <ol className={`flex flex-wrap items-center gap-2 font-pixel-zh ${large ? "text-xl" : "text-base"}`}>
      {steps.map((label, i) => (
        <li key={label} className="flex items-center gap-2">
          <span className={`border-2 px-2.5 py-0.5 ${
            i < step ? "border-fg-muted bg-fg-muted/25 text-fg-primary"
              : i === step ? "border-accent bg-accent/25 text-fg-primary shadow-glow"
                : "border-line text-fg-faint"}`}>
            {i + 1}. {label}
          </span>
          {i < steps.length - 1 && <span aria-hidden className="text-fg-faint">▶</span>}
        </li>
      ))}
    </ol>
  );
}
