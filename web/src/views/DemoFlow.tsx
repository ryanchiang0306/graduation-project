import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Channel, CountUp, DeckTitle, Node, RunnerDot, STAGGER, useFlowWalker } from "../deck/deckFx";
import "../deck/deck.css";
import { fmt, S } from "../ui/strings";

/**
 * Demo 流程頁:監控畫面依序走七步(鏈式協定介紹 → 效能與安全性 → Demo → 編碼表協定同樣三步 → 專題總結)。
 * 介紹、效能與安全性、總結是整頁說明(內容同 05dc321 的簡報頁,出自專題書面報告;動畫積木沿用開場簡報的 deckFx);
 * 兩個 Demo 步驟不是說明頁,就是監控畫面本身(Monitor 依 demo 欄位切換協定)。
 * 換頁:說明頁底下有上一頁 / 下一頁;Demo 頁平常沒有換頁按鈕,那個協定的 run 跑完才在右下角淡出一顆小小的「下一頁」(DemoNext)。
 * 純教學內容,不讀任何執行中的資料。
 */
const P = S.pages;

export type FlowPage =
  | { step: number; title: string; body: ReactNode; demo?: undefined }
  | { step: number; demo: string };

/** 這個協定的 Demo 步驟是第幾頁(run 開始時監控畫面自動跳過去) */
export const demoPageOf = (protocol: string | null | undefined) => FLOW_PAGES.findIndex((p) => p.demo === protocol);

/** 這一頁屬於哪個協定(介紹、效能與安全性、Demo 三步同一個協定;總結頁不屬於任何一個) */
export function protocolOfPage(page: number): string | undefined {
  const step = FLOW_PAGES[page].step;
  return FLOW_PAGES.find((p) => p.demo !== undefined && Math.floor(p.step / 3) === Math.floor(step / 3))?.demo;
}

// ---------------------------------------------------------------- 小積木(同開場簡報)

function In({ i, children, className = "", style }: { i: number; children: ReactNode; className?: string; style?: CSSProperties }) {
  return <div className={`deck-in ${className}`} style={{ animationDelay: `${i * STAGGER}ms`, ...style }}>{children}</div>;
}
const delay = (i: number): CSSProperties => ({ animationDelay: `${i * STAGGER}ms` });
function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-lg border border-line bg-bg-raised/50 p-5 ${className}`}>{children}</div>;
}
function Src({ children }: { children: ReactNode }) {
  return <div className="text-sm text-fg-faint">{P.src}:{children}</div>;
}

// ---------------------------------------------------------------- 頁框

/** 說明頁的設計尺寸;實際顯示時整塊等比縮放到可用空間,投影機解析度不同也不會疊字 */
const DESIGN_W = 1536;
const DESIGN_H = 740;

/** 一頁說明:標題 + 內容,排在固定尺寸再等比縮放置中;底下是上一頁 / 下一頁 */
export function FlowSlide({ page, onGo }: { page: number; onGo: (p: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ s: 1, x: 0, y: 0 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth, h = el.clientHeight;
      const k = Math.min(w / DESIGN_W, h / DESIGN_H);
      setFit({ s: k, x: (w - DESIGN_W * k) / 2, y: (h - DESIGN_H * k) / 2 });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const p = FLOW_PAGES[page];
  if (p.demo !== undefined) return null;
  return (
    <div className="glass flex min-h-0 flex-1 flex-col gap-2 rounded-lg p-3 shadow-panel">
    <div ref={box} className="relative min-h-0 flex-1 overflow-hidden">
      <div key={page} className="deck-in absolute flex flex-col gap-4 p-6"
           style={{ width: DESIGN_W, height: DESIGN_H, left: fit.x, top: fit.y, transform: `scale(${fit.s})`, transformOrigin: "0 0" }}>
        <h2 className="font-display text-3xl font-bold leading-tight"><DeckTitle text={p.title} /></h2>
        <div className="min-h-0 flex-1" aria-live="polite">{p.body}</div>
      </div>
    </div>
    <nav aria-label={P.label} className="flex shrink-0 items-center gap-3">
      <button type="button" disabled={page === 0} onClick={() => onGo(page - 1)}
              className="rounded-full border border-line px-5 py-1.5 text-lg text-fg-muted hover:text-fg-primary disabled:opacity-30">
        {P.prev}
      </button>
      <span className="flex-1 text-center font-mono text-sm text-fg-faint">{fmt(P.pageOf, { i: page + 1, n: FLOW_PAGES.length })} · {P.keys}</span>
      <button type="button" disabled={page === FLOW_PAGES.length - 1} onClick={() => onGo(page + 1)}
              className="btn-primary rounded-full px-5 py-1.5 text-lg font-bold disabled:opacity-30">
        {P.next}
      </button>
    </nav>
    </div>
  );
}

// ---------------------------------------------------------------- 圖與共用頁型

const ACTOR_EDGE = { alice: "border-actor-alice/60", bob: "border-actor-bob/60", both: "border-accent/60" } as const;

// ---------------------------------------------------------------- 圖

/** 協定 B:P_detected = 1 − (½)^(n/2) 的曲線,線條由左往右畫出,一顆點沿著曲線跑到 1 */
function DetectCurve({ i }: { i: number }) {
  const W = 520, H = 220, L = 56, R = 16, T = 16, B = 44, NMAX = 40;
  const x = (n: number) => L + (n / NMAX) * (W - L - R);
  const y = (p: number) => T + (1 - p) * (H - T - B);
  const ns = Array.from({ length: NMAX + 1 }, (_, n) => n);
  const pts = ns.map((n) => `${x(n)},${y(1 - 0.5 ** (n / 2))}`).join(" ");
  const path = `M${ns.map((n) => `${x(n)},${y(1 - 0.5 ** (n / 2))}`).join(" L")}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={P.secB.ir}>
      <defs>
        {/* 遮罩只看亮度,白色 = 顯示;不是畫面色彩 */}
        <mask id="deck-curve-mask" maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={H}>
          <rect x={L} y={0} width={W - L} height={H} fill="white" className="deck-draw"
                style={{ transformBox: "view-box", transformOrigin: `${L}px 0px`, ...delay(i) }} />
        </mask>
      </defs>
      {[0, 0.5, 1].map((p) => (
        <g key={p}>
          <line x1={L} x2={W - R} y1={y(p)} y2={y(p)} className="stroke-line" strokeWidth={1} />
          <text x={L - 8} y={y(p)} textAnchor="end" dominantBaseline="central" className="fill-fg-faint font-mono text-sm">{p}</text>
        </g>
      ))}
      {[0, 10, 20, 30, 40].map((n) => (
        <text key={n} x={x(n)} y={H - B + 20} textAnchor="middle" className="fill-fg-faint font-mono text-sm">{n}</text>
      ))}
      <text x={(L + W - R) / 2} y={H - 4} textAnchor="middle" className="fill-fg-muted text-sm">{P.secB.axisN}</text>
      <polyline points={pts} fill="none" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round"
                className="stroke-state-danger" mask="url(#deck-curve-mask)" />
      <RunnerDot path={path} end={{ x: x(NMAX), y: y(1 - 0.5 ** (NMAX / 2)) }} delayMs={i * STAGGER} cls="fill-state-danger" />
    </svg>
  );
}

function Formula({ children, big = false }: { children: ReactNode; big?: boolean }) {
  return <div className={`font-mono ${big ? "text-2xl font-bold" : "text-lg"} leading-relaxed`}>{children}</div>;
}

/** 協定 A 竊聽錯誤率(論文表 3;數值同 tests/test_cluster_dual_chain_intercept.py 的 TABLE3) */
const TABLE3 = [
  { s: "(0, 0)", d: 1 / 2, q: 1 / 4 },
  { s: "(0, 1)", d: 3 / 4, q: 1 / 2 },
  { s: "(1, 0)", d: 3 / 4, q: 1 / 2 },
  { s: "(1, 1)", d: 1 / 2, q: 1 / 4 },
] as const;

function Bar({ i, frac, cls }: { i: number; frac: number; cls: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="relative h-4 flex-1 rounded-sm bg-bg-raised">
        <div className={`deck-grow absolute inset-y-0 left-0 rounded-sm ${cls}`} style={{ width: `${frac * 100}%`, ...delay(i) }} />
      </div>
      <span className="w-16 text-right text-lg"><CountUp to={frac * 100} delay={i * STAGGER} dur={700} />%</span>
    </div>
  );
}

// ---------------------------------------------------------------- 共用頁型

function StepsSlide({ steps, aside }: { steps: readonly { who: string; t: string; d: string }[]; aside?: ReactNode }) {
  const walk = useFlowWalker(steps.length, (steps.length + 2) * STAGGER + 500);
  return (
    <div className="flex h-full gap-6">
      <div ref={walk.box} className="relative flex min-w-0 flex-1 flex-col gap-2 pl-4">
        {walk.dot}
        <div className="grid grid-cols-2 gap-3 pb-1 text-center text-lg font-bold">
          <span className="text-actor-alice">{P.flow.lanes.alice}</span>
          <span className="text-actor-bob">{P.flow.lanes.bob}</span>
        </div>
        {steps.map((st, k) => {
          const who = st.who as "alice" | "bob" | "both";
          const col = who === "alice" ? "col-start-1" : who === "bob" ? "col-start-2" : "col-span-2";
          const on = walk.at === k;
          return (
            <In key={k} i={k + 1} className="grid grid-cols-2 gap-3">
              <div ref={(el) => { walk.steps.current[k] = el; }}
                   className={`${col} relative flex gap-3 rounded-md border-l-4 ${ACTOR_EDGE[who]} bg-bg-raised/60 px-4 py-2`}>
                {/* 光點走到這一步:外框發光 */}
                <span aria-hidden className="pointer-events-none absolute inset-0 rounded-md border-2 border-accent-2 shadow-glow"
                      style={{ opacity: on ? 1 : 0, transition: "opacity var(--tk-motion-slow) var(--tk-ease-settle)" }} />
                <span className={`font-mono text-lg ${on ? "text-accent-2" : "text-fg-faint"}`}>{k + 1}</span>
                <div className="flex flex-col">
                  <span className="text-lg font-bold">{st.t}</span>
                  <span className="text-base text-fg-muted">{st.d}</span>
                </div>
              </div>
            </In>
          );
        })}
      </div>
      {aside}
    </div>
  );
}

/** 與現有協定比較:表格逐列出現,本研究那一列標成重點(數字來自書面報告表 2.2、4.7) */
function CmpTable({ cols, rows, ours }: { cols: readonly string[]; rows: readonly (readonly string[])[]; ours: readonly string[] }) {
  return (
    <table className="w-full border-collapse text-left text-lg">
      <thead>
        <tr className="deck-in border-b border-line text-fg-muted" style={delay(1)}>
          {cols.map((c) => <th key={c} className="px-3 py-2 font-normal">{c}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, k) => (
          <tr key={r[0]} className="deck-in border-b border-line/60" style={delay(k + 2)}>
            {r.map((c, n) => <td key={n} className={`px-3 py-2 ${n === 0 ? "font-bold" : ""}`}>{c}</td>)}
          </tr>
        ))}
        <tr className="deck-alarm border-b border-accent/60 bg-accent/10 font-bold text-accent" style={delay(rows.length + 3)}>
          {ours.map((c, n) => <td key={n} className="px-3 py-3">{c}</td>)}
        </tr>
      </tbody>
    </table>
  );
}

function CmpA() {
  const c = P.cmp;
  return (
    <div className="flex flex-col gap-5">
      <CmpTable cols={c.colsA} rows={c.rowsA.map((r) => [r.who, r.res, r.how, r.set, r.eta])}
                ours={[c.oursA.who, c.oursA.res, c.oursA.how, c.oursA.set, c.oursA.eta]} />
      <In i={7} className="text-lg text-fg-muted">{c.noteA}</In>
      <In i={8}><Src>{c.src}</Src></In>
    </div>
  );
}

function CmpB() {
  const c = P.cmp;
  return (
    <div className="flex flex-col gap-5">
      <CmpTable cols={c.colsB} rows={c.rowsB.map((r) => [r.who, r.res, r.how, r.rel])}
                ours={[c.oursB.who, c.oursB.res, c.oursB.how, c.oursB.rel]} />
      <In i={8} className="text-lg text-fg-muted">{c.noteB}</In>
      <In i={9}><Src>{c.src}</Src></In>
    </div>
  );
}

/** 效率:定義兩條公式 → 原始 1/2 一路檢查到最後的效率,長條跟著縮短(書面報告 §4.4.1) */
function EffSlide({ steps, note }: { steps: readonly { label: string; set: string; frac: number; value: string }[]; note: string }) {
  const e = P.eff;
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-6">
        <In i={1}><Card className="h-full">
          <Formula big>{e.def}</Formula>
          <div className="mt-1 text-base text-fg-muted">{e.defNote}</div>
        </Card></In>
        <In i={2}><Card className="h-full">
          <Formula big>{e.general}</Formula>
          <div className="mt-1 text-base text-fg-muted">{e.generalNote}</div>
        </Card></In>
      </div>
      <div className="flex items-stretch gap-4">
        {steps.map((st, k) => (
          <div key={st.label} className="contents">
            {k > 0 && <div className="deck-pop self-center text-3xl font-bold text-accent" style={delay(3 + k * 2)}>→</div>}
            <div className="deck-pop flex-1" style={delay(4 + k * 2)}>
              <Card className={`h-full ${k === steps.length - 1 ? "border-accent/60 shadow-glow" : ""}`}>
                <div className="text-lg text-fg-muted">{st.label}</div>
                <div className={`font-display text-3xl font-bold ${k === steps.length - 1 ? "text-accent" : ""}`}>η = {st.value}</div>
                <div className="font-mono text-base text-fg-faint">{st.set}</div>
                <div className="relative mt-3 h-3 rounded-sm bg-bg-raised">
                  <div className="deck-grow absolute inset-y-0 left-0 rounded-sm bg-accent" style={{ width: `${st.frac * 200}%`, ...delay(5 + k * 2) }} />
                </div>
              </Card>
            </div>
          </div>
        ))}
      </div>
      <In i={10} className="text-lg">{note}</In>
      <div className="deck-alarm text-lg font-bold text-state-warn" style={delay(11)}>{e.caveat}</div>
      <In i={12}><Src>{e.src}</Src></In>
    </div>
  );
}

// ---------------------------------------------------------------- 每一頁

export const FLOW_PAGES: FlowPage[] = [
  // ---- 協定 A
  {
    step: 0, title: P.flow.titleA,
    body: <StepsSlide steps={P.flow.a} aside={
      <In i={0} className="flex w-72 flex-col justify-center">
        <Card className="shadow-glow"><div className="text-base text-fg-muted">{S.proto.cluster_dual_chain.resource}</div>
          <div className="mt-2 font-mono text-lg font-bold text-gradient">{P.flow.resource}</div>
          <div className="mt-2 text-sm text-fg-muted">{S.proto.cluster_dual_chain.order}</div></Card>
      </In>} />,
  },
  {
    step: 1, title: P.secA.title,
    body: (
      <div className="grid h-full grid-cols-[1.1fr_1fr] gap-6">
        <div className="flex flex-col gap-2">
          <Channel eve left={<Node who="alice" size="md" />} right={<Node who="bob" size="md" />} />
          <In i={1} className="text-lg">{P.secA.fig}</In>
          <In i={1} className="flex gap-6 text-base text-fg-muted">
            <span className="flex items-center gap-2"><span className="inline-block h-3 w-6 rounded-sm bg-state-danger" />{P.secA.legend[0]}</span>
            <span className="flex items-center gap-2"><span className="inline-block h-3 w-6 rounded-sm bg-state-warn" />{P.secA.legend[1]}</span>
          </In>
          {TABLE3.map((r, k) => (
            <In key={r.s} i={k + 2} className="grid grid-cols-[5rem_1fr] items-center gap-3">
              <span className="font-mono text-lg text-fg-muted">{r.s}</span>
              <div className="flex flex-col gap-0.5">
                <Bar i={k + 2} frac={r.d} cls="bg-state-danger" />
                <Bar i={k + 2} frac={r.q} cls="bg-state-warn" />
              </div>
            </In>
          ))}
          <div className="deck-alarm text-xl font-bold text-state-ok" style={delay(8)}>{P.secA.claim}</div>
        </div>
        <div className="flex flex-col gap-4">
          <In i={9}><Card>
            <div className="text-xl font-bold">{P.secA.ir}</div>
            <div className="mt-2 text-base text-fg-muted">{P.secA.irTwo}</div>
            <Formula big>P<sub>D</sub> = 1 − (1/2)<sup>c</sup></Formula>
            <div className="mt-1 text-base text-fg-muted">{P.secA.irOne}</div>
            <Formula big>P<sub>D</sub> = 1 − (3/4)<sup>c</sup></Formula>
            <div className="mt-1 text-sm text-fg-faint">{P.secA.irNote}</div>
          </Card></In>
          <In i={11}><Card>
            <div className="text-xl font-bold">{P.secA.ca}</div>
            <div className="mt-1 font-mono text-base">{P.secA.caOp}</div>
            <div className="mt-2 text-base text-fg-muted">① {P.secA.caStep1}</div>
            <div className="mt-1 text-base text-fg-muted">② {P.secA.caStep2}</div>
            <div className="deck-alarm mt-2 text-lg font-bold text-accent" style={delay(14)}>{P.secA.caEnd}</div>
          </Card></In>
          <In i={15}><Src>{P.secA.src}</Src></In>
        </div>
      </div>
    ),
  },
  {
    step: 1, title: P.eff.titleA,
    body: <EffSlide note={P.eff.noteA} steps={[
      { label: P.eff.raw, set: P.eff.rawSet, frac: 1 / 2, value: "1/2" },
      { label: P.eff.afterA1, set: P.eff.afterA1Set, frac: 1 / 4, value: "1/4" },
      { label: P.eff.afterA2, set: P.eff.afterA2Set, frac: 1 / 8, value: "1/8" },
    ]} />,
  },
  { step: 1, title: P.cmp.titleA, body: <CmpA /> },
  { step: 2, demo: "cluster_dual_chain" },
  // ---- 協定 B
  {
    step: 3, title: P.flow.titleB,
    body: <StepsSlide steps={P.flow.b} aside={
      <In i={0} className="flex w-[26rem] flex-col justify-center">
        <Card className="shadow-glow">
          <div className="text-base text-fg-muted">{S.proto.case_chart.table}</div>
          <table className="mt-2 w-full border-collapse text-left text-base">
            <thead><tr className="border-b border-line text-fg-muted">
              <th className="py-1 pr-2 font-normal">{S.proto.case_chart.colBob}</th>
              <th className="py-1 pr-2 font-normal">{S.proto.case_chart.colAlice}</th>
              <th className="py-1 font-normal">{S.proto.case_chart.colRule}</th>
            </tr></thead>
            <tbody>
              {S.proto.case_chart.rows.map((r, k) => (
                <tr key={r.bob} className="deck-in border-b border-line/60" style={delay(k + 1)}>
                  <td className="py-1 pr-2 font-mono text-actor-bob">{r.bob}</td>
                  <td className="py-1 pr-2 text-actor-alice">{r.alice}</td>
                  <td className="py-1 font-mono">{r.rule}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </In>} />,
  },
  {
    step: 4, title: P.secB.title,
    body: (
      <div className="grid h-full grid-cols-2 gap-6">
        <div className="flex flex-col gap-2">
          <In i={1} className="text-xl font-bold">{P.secB.ir}</In>
          <Channel eve left={<Node who="alice" size="md" />} right={<Node who="bob" size="md" />} />
          <In i={2} className="text-base text-fg-muted">{P.secB.irWhy}</In>
          <div className="deck-pop origin-left" style={delay(3)}><Formula big>P<sub>detected</sub> = 1 − (½)<sup>n/2</sup></Formula></div>
          <In i={4} className="max-w-[620px]"><DetectCurve i={5} /></In>
          <div className="deck-alarm text-xl font-bold text-state-ok" style={delay(16)}>{P.secB.lim}</div>
        </div>
        <div className="flex flex-col gap-4">
          <In i={6}><Card>
            <div className="text-xl font-bold">{P.secB.ca}</div>
            <div className="mt-1 text-base text-fg-muted">{P.secB.caWhy}</div>
            <Formula>{P.secB.ue}</Formula>
            <div className="text-base text-fg-muted">{P.secB.ueMore}</div>
            <div className="deck-pop mt-2 origin-left font-mono text-lg font-bold text-accent" style={delay(9)}>{P.secB.cond}</div>
          </Card></In>
          <div className="deck-alarm text-lg font-bold text-accent" style={delay(10)}>{P.secB.caEnd}</div>
          <In i={11}><Card>
            <div className="text-xl font-bold">{P.secB.trojan}</div>
            <div className="mt-1 text-lg text-fg-muted">{P.secB.trojanWhy}</div>
          </Card></In>
          <In i={12}><Src>{P.secB.src}</Src></In>
        </div>
      </div>
    ),
  },
  {
    step: 4, title: P.eff.titleB,
    body: <EffSlide note={P.eff.noteB} steps={[
      { label: P.eff.raw, set: P.eff.rawSet, frac: 1 / 2, value: "1/2" },
      { label: P.eff.afterB, set: P.eff.afterBSet, frac: 1 / 4, value: "1/4" },
    ]} />,
  },
  { step: 4, title: P.cmp.titleB, body: <CmpB /> },
  { step: 5, demo: "case_chart" },
  {
    step: 6, title: P.sum.title,
    body: (
      <div className="flex h-full flex-col gap-5">
        <div className="deck-pop origin-left text-2xl font-bold text-gradient" style={delay(1)}>{P.sum.lead}</div>
        <div className="grid grid-cols-2 gap-6">
          {P.sum.protos.map((p, k) => (
            <In key={p.name} i={k * 2 + 2}><Card className="flex h-full items-center gap-6">
              <div className="flex-1">
                <div className={`font-display text-2xl font-bold ${k === 0 ? "text-actor-alice" : "text-actor-bob"}`}>{p.name}</div>
                <div className="mt-2 text-xl">{p.point}</div>
              </div>
              <div className="flex flex-col items-center">
                <span className="text-base text-fg-muted">{P.sum.etaLabel}</span>
                <span className="font-display text-3xl font-bold text-accent">{p.eta}</span>
                <span className="text-sm text-fg-faint">{p.etaNote}</span>
              </div>
            </Card></In>
          ))}
        </div>
        <In i={6} className="text-xl font-bold">{P.sum.attacksTitle}</In>
        <div className="grid grid-cols-3 gap-5">
          {P.sum.attacks.map((a, k) => (
            <In key={a.name} i={7 + k * 2}><Card className="h-full">
              <div className="text-lg text-fg-muted">{a.name}</div>
              <div className="font-mono text-2xl font-bold text-state-ok">{a.res}</div>
              <div className="mt-1 text-base text-fg-muted">{a.note}</div>
            </Card></In>
          ))}
        </div>
        <div className="deck-alarm text-lg font-bold text-state-warn" style={delay(14)}>{P.sum.limit}</div>
        <In i={15}><Src>{P.sum.src}</Src></In>
      </div>
    ),
  },
];

/** Demo 頁右下角的「下一頁」:小小的、不搶戲,run 跑完才慢慢淡出來 */
export function DemoNext({ onNext }: { onNext: () => void }) {
  return (
    <button type="button" onClick={onNext} style={{ animationDuration: "2.4s" }}
            className="deck-fade fixed bottom-2 right-4 z-40 rounded-full px-3 py-1 text-sm text-fg-faint opacity-60 hover:text-fg-primary hover:opacity-100">
      {P.next}
    </button>
  );
}
