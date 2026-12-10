import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Channel, CountUp, Node, RunnerDot, STAGGER, useDeckStyle } from "./deckFx";
import { PAPER_T2, PAPER_T5, S } from "../ui/strings";

/**
 * 開場簡報裡的兩個協定段落(原本在監控畫面的 Demo 流程頁,2026-12-10 搬進簡報):
 * 流程(論文 Figure 2 的雙生命線畫法)→ 安全分析 → 效率 → 與現有協定比較,接著換到監控畫面 Demo。
 * 純教學內容,不讀任何執行中的資料。
 */
const P = S.pages;

// ---------------------------------------------------------------- 小積木(同開場簡報)

function In({ i, children, className = "", style }: { i: number; children: ReactNode; className?: string; style?: CSSProperties }) {
  return <div className={`deck-in ${className}`} style={{ animationDelay: `${i * STAGGER}ms`, ...style }}>{children}</div>;
}
const delay = (i: number): CSSProperties => ({ animationDelay: `${i * STAGGER}ms` });
function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-lg border border-line bg-bg-raised/50 p-5 ${className}`}>{children}</div>;
}
function Src({ children }: { children: ReactNode }) {
  const style = useDeckStyle();
  return style === "plate"
    ? <div className="border-t border-line pt-1 font-mono text-sm text-fg-faint"><sup>¹</sup> {P.src}:{children}</div>
    : <div className="text-sm text-fg-faint">{P.src}:{children}</div>;
}
function Formula({ children, big = false }: { children: ReactNode; big?: boolean }) {
  return <div className={`font-mono ${big ? "text-2xl font-bold" : "text-lg"} leading-relaxed`}>{children}</div>;
}

/** 內容比可用高度高就整塊等比縮小(寬度跟著縮、置中),不會被切掉 */
function FitBox({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(1);
  useLayoutEffect(() => {
    const o = outer.current, n = inner.current;
    if (!o || !n) return;
    const measure = () => setK(Math.min(1, o.clientHeight / Math.max(1, n.scrollHeight)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(o); ro.observe(n);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={outer} className="relative h-full w-full overflow-hidden">
      <div ref={inner} style={{ transform: `scale(${k})`, transformOrigin: "top center" }}>{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------- 流程:論文 Figure 2 的畫法

type Who = "alice" | "bob";
type SeqStep =
  | { kind: "local"; who: Who | "both"; t: string; d?: string }
  | { kind: "q" | "c"; from: Who; t: string };

/** 一則訊息:標籤在上、箭頭在下;量子通道虛線、古典通道實線,箭頭從送出的那一側長出來 */
function Msg({ s, i }: { s: Extract<SeqStep, { kind: "q" | "c" }>; i: number }) {
  const toBob = s.from === "alice";
  const q = s.kind === "q";
  return (
    <div className="flex flex-col items-stretch justify-center px-1 py-1">
      <span className={`text-center text-base leading-tight ${q ? "font-bold text-accent-2" : ""}`}>{s.t}</span>
      <div className={`deck-grow relative mt-1 h-0 border-t-2 ${q ? "border-dashed border-accent-2" : "border-fg-muted"}`}
           style={{ ...delay(i), transformOrigin: toBob ? "left" : "right" }}>
        <span aria-hidden className={`absolute -top-[7px] h-0 w-0 border-y-[6px] border-y-transparent ${toBob
          ? `-right-1 border-l-[10px] ${q ? "border-l-accent-2" : "border-l-fg-muted"}`
          : `-left-1 border-r-[10px] ${q ? "border-r-accent-2" : "border-r-fg-muted"}`}`} />
      </div>
    </div>
  );
}

function Local({ s, side }: { s: Extract<SeqStep, { kind: "local" }>; side: "alice" | "bob" | "both" }) {
  const edge = side === "alice" ? "border-actor-alice/70" : side === "bob" ? "border-actor-bob/70" : "border-accent/70";
  return (
    <div className={`rounded-md border-2 ${edge} bg-bg-raised/80 px-3 py-0.5 ${side === "both" ? "text-center shadow-glow" : ""}`}>
      <div className="text-base font-bold leading-tight">{s.t}</div>
      {s.d && <div className="font-mono text-sm leading-tight text-fg-muted">{s.d}</div>}
    </div>
  );
}

/**
 * 兩條生命線(Alice 左、Bob 右),由上往下一步一步出現:
 * 自己做的事畫在自己那一側,訊息畫成兩線之間的箭頭;最底下是圖例。
 */
function SeqDiagram({ steps, aliceNote, bobNote, roomy = false }: { steps: readonly SeqStep[]; aliceNote?: ReactNode; bobNote?: ReactNode; roomy?: boolean }) {
  const cols = "grid grid-cols-[1fr_0.9fr_1fr]";
  const lines = "border-x-[3px] border-l-actor-alice/70 border-r-actor-bob/70";
  return (
    <div className="flex flex-col">
      <In i={0} className={cols}>
        <div className="flex items-baseline justify-end gap-4 pr-3">
          {aliceNote}
          <span className="font-display text-2xl font-bold text-actor-alice">Alice</span>
        </div>
        <div className={lines} />
        <div className="flex items-baseline gap-4 pl-3">
          <span className="font-display text-2xl font-bold text-actor-bob">Bob</span>
          {bobNote}
        </div>
      </In>
      <div className="flex flex-col">
        {steps.map((s, k) => (
          <In key={k} i={k + 1} className={cols}>
            <div className="flex items-center justify-end py-px pr-3">
              {s.kind === "local" && s.who === "alice" && <Local s={s} side="alice" />}
            </div>
            <div className={`${lines} flex ${roomy ? "min-h-[4.25rem]" : "min-h-[2.4rem]"} flex-col justify-center px-2`}>
              {s.kind === "local" && s.who === "both" && <Local s={s} side="both" />}
              {s.kind !== "local" && <Msg s={s} i={k + 1} />}
            </div>
            <div className="flex items-center py-px pl-3">
              {s.kind === "local" && s.who === "bob" && <Local s={s} side="bob" />}
            </div>
          </In>
        ))}
      </div>
      <In i={steps.length + 1} className="mt-2 flex justify-center gap-10 border-t border-line pt-2 text-base text-fg-muted">
        <span className="flex items-center gap-2"><span className="inline-block w-12 border-t-2 border-dashed border-accent-2" />{P.flow.legend.q}</span>
        <span className="flex items-center gap-2"><span className="inline-block w-12 border-t-2 border-fg-muted" />{P.flow.legend.c}</span>
      </In>
    </div>
  );
}

// ---------------------------------------------------------------- 偵測機率曲線

/** 偵測機率曲線:線條由左往右畫出,一顆點沿著曲線跑到底 */
function DetectCurve({ i, id, f, nmax, ticks, axis, label }: {
  i: number; id: string; f: (n: number) => number; nmax: number; ticks: number[]; axis: string; label: string;
}) {
  const W = 560, H = 240, L = 64, R = 20, T = 16, B = 48;
  const x = (n: number) => L + (n / nmax) * (W - L - R);
  const y = (p: number) => T + (1 - p) * (H - T - B);
  const ns = Array.from({ length: nmax * 4 + 1 }, (_, k) => k / 4);
  const pts = ns.map((n) => `${x(n)},${y(f(n))}`);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={label}>
      <defs>
        {/* 遮罩只看亮度,白色 = 顯示;不是畫面色彩 */}
        <mask id={id} maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={H}>
          <rect x={L} y={0} width={W - L} height={H} fill="white" className="deck-draw"
                style={{ transformBox: "view-box", transformOrigin: `${L}px 0px`, ...delay(i) }} />
        </mask>
      </defs>
      {[0, 0.5, 1].map((p) => (
        <g key={p}>
          <line x1={L} x2={W - R} y1={y(p)} y2={y(p)} className="stroke-line" strokeWidth={1} />
          <text x={L - 8} y={y(p)} textAnchor="end" dominantBaseline="central" className="fill-fg-faint font-mono text-base">{p * 100}%</text>
        </g>
      ))}
      {ticks.map((n) => (
        <text key={n} x={x(n)} y={H - B + 22} textAnchor="middle" className="fill-fg-faint font-mono text-base">{n}</text>
      ))}
      <text x={(L + W - R) / 2} y={H - 4} textAnchor="middle" className="fill-fg-muted text-base">{axis}</text>
      <polyline points={pts.join(" ")} fill="none" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round"
                className="stroke-state-ok" mask={`url(#${id})`} />
      <RunnerDot path={`M${pts.join(" L")}`} end={{ x: x(nmax), y: y(f(nmax)) }} delayMs={i * STAGGER} cls="fill-state-ok" />
    </svg>
  );
}

// ---------------------------------------------------------------- 共用頁型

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

/** 與現有協定比較:各協定論文的比較表(協定當欄),項目逐列出現,「本研究」那一欄標成重點 */
function CmpSlide({ t }: { t: typeof PAPER_T2 | typeof PAPER_T5 }) {
  const hi = (n: number) => (n === t.oursCol ? "bg-accent/10 font-bold text-accent" : "");
  const pad = t.rows.length > 8 ? "py-1.5" : "py-2.5";
  return (
    <div className="flex flex-col gap-5">
      <In i={0} className="text-lg font-bold text-fg-muted">{t.title}</In>
      <table className="w-full border-collapse text-left text-lg">
        <thead>
          <tr className="deck-in border-b border-line text-fg-muted" style={delay(1)}>
            {t.cols.map((c, n) => <th key={n} className={`px-3 py-2 font-normal ${hi(n)}`}>{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {t.rows.map((r, k) => (
            <tr key={r[0]} className="deck-in border-b border-line/60" style={delay(k + 2)}>
              {r.map((c, n) => <td key={n} className={`px-3 ${pad} ${n === 0 ? "font-bold" : hi(n)}`}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <In i={t.rows.length + 2} className="text-lg text-fg-muted">{t.note}</In>
      <In i={t.rows.length + 3}><Src>{t.src}</Src></In>
    </div>
  );
}

/** 效率:該協定論文的兩條定義 → 原始 1/2 一路檢查到最後的效率,長條跟著縮短 */
function EffSlide({ id }: { id: "cluster_dual_chain" | "case_chart" }) {
  const e = S.analysis.byProtocol[id].eff;
  const steps = e.steps.map((st) => { const [n, d] = st.value.split("/").map(Number); return { ...st, frac: n / d }; });
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-6">
        {e.defs.map((d, k) => (
          <In key={d.f} i={k + 1}><Card className="h-full">
            <Formula big>{d.f}</Formula>
            <div className="mt-1 text-lg text-fg-muted">{d.note}</div>
          </Card></In>
        ))}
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
      <In i={10} className="text-xl">{e.note}</In>
      <div className="deck-alarm text-xl font-bold text-state-warn" style={delay(11)}>{S.analysis.eff.caveat}</div>
      <In i={12}><Src>{e.src}</Src></In>
    </div>
  );
}

// ---------------------------------------------------------------- 協定 A

/** 論文 Table 1:由 R_s 直接算出(與 RuleSheet、tests/test_cluster_dual_chain_ideal.py 一致) */
type Bits = [number, number];
const rMap = (s: number, [a1, a2]: Bits): Bits => (s === 0 ? [a1 ^ a2, a1] : [a2, a1 ^ a2]);
const TABLE1 = [0, 1].flatMap((s) => ([[0, 0], [0, 1], [1, 0], [1, 1]] as Bits[]).map((a) => {
  const k = rMap(s, a);
  return { s, a: `${a[0]}${a[1]}`, k: `${k[0]}${k[1]}`, next: k[0] ^ k[1] };
}));

function Table1() {
  const t = P.flow.t1;
  return (
    <Card className="!p-4 shadow-glow">
      <div className="text-lg font-bold">{t.title}</div>
      <table className="mt-2 w-full border-collapse text-center font-mono text-base">
        <thead><tr className="border-b border-line font-sans text-sm text-fg-muted">
          {t.cols.map((c) => <th key={c} className="px-1 py-1 font-normal">{c}</th>)}
        </tr></thead>
        <tbody>
          {TABLE1.map((r, k) => (
            <tr key={k} className={`deck-in border-b border-line/50 ${r.s ? "bg-accent/5" : ""}`} style={delay(k + 2)}>
              <td className="py-1 font-bold">{r.s}</td>
              <td className="py-1 text-fg-muted">{t.ops[r.s]}</td>
              <td className="py-1 text-actor-alice">{r.a}</td>
              <td className="py-1 text-actor-bob">{r.k}</td>
              <td className="py-1 font-bold text-accent">{r.k}</td>
              <td className="py-1">{r.next}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 flex flex-col font-mono text-base">{t.r.map((x) => <span key={x}>{x}</span>)}</div>
      <div className="mt-1 text-sm text-fg-muted">{t.note}</div>
      <div className="mt-1 text-sm text-fg-faint">{P.src}:{t.src}</div>
    </Card>
  );
}

/** 鏈式結構示範:從 s=0 開始,三回合 Alice 的量測結果固定,K 與下一個 s 由 R_s 算出(同表 1) */
const CHAIN_DEMO = (["11", "01", "01"] as const).reduce<{ s: number; a: string; k: string; next: number }[]>((acc, a) => {
  const s = acc.length ? acc[acc.length - 1].next : 0;
  const k = rMap(s, [Number(a[0]), Number(a[1])] as Bits);
  return [...acc, { s, a, k: `${k[0]}${k[1]}`, next: k[0] ^ k[1] }];
}, []);

function ChainIntro() {
  const c = P.chain;
  const ops = P.flow.t1.ops;
  return (
    <FitBox>
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-3 gap-5">
        {c.steps.map((x, k) => (
          <In key={x.t} i={k * 2 + 1}><Card className="h-full">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-2xl font-bold text-accent">{x.n}</span>
              <span className="text-2xl font-bold">{x.t}</span>
            </div>
            <div className="mt-2 text-xl leading-snug text-fg-muted">{x.d}</div>
          </Card></In>
        ))}
      </div>
      <div className="flex items-stretch gap-3">
        {CHAIN_DEMO.map((r, k) => {
          const prev = CHAIN_DEMO[k - 1];
          return (
            <div key={k} className="contents">
              {prev && (
                <div className="deck-pop flex w-28 shrink-0 flex-col items-center justify-center text-center" style={delay(8 + k * 3)}>
                  <span className="font-mono text-lg">{prev.k[0]} {prev.next ? "≠" : "="} {prev.k[1]}</span>
                  <span className="text-3xl font-bold text-accent">→</span>
                  <span className="text-base text-fg-muted">{prev.next ? c.diff : c.same}</span>
                </div>
              )}
              <div className="deck-in flex-1" style={delay(9 + k * 3)}>
                <Card className={`h-full !p-4 ${r.s ? "border-accent/60" : "border-accent-2/60"}`}>
                  <div className="text-lg text-fg-muted">{c.round.replace("{i}", String(k + 1))}</div>
                  <div className={`font-mono text-3xl font-bold ${r.s ? "text-accent" : "text-accent-2"}`}>{ops[r.s]}</div>
                  <div className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 text-lg">
                    <span className="text-fg-muted">{c.mrA}</span><span className="font-mono text-actor-alice">{r.a}</span>
                    <span className="text-fg-muted">{c.key}</span><span className="font-mono font-bold">{r.k}</span>
                  </div>
                </Card>
              </div>
            </div>
          );
        })}
        <div className="deck-in flex items-center text-4xl font-bold text-fg-muted" style={delay(17)}>{c.more}</div>
      </div>
      <div className="deck-alarm text-2xl font-bold text-state-ok" style={delay(18)}>{c.end}</div>
      <In i={19}><Src>{c.src}</Src></In>
    </div>
    </FitBox>
  );
}

const ClusterNote = (
  <span className="font-mono text-base text-gradient font-bold">{P.flow.resource}</span>
);

function SecA() {
  return (
    <FitBox>
    <div className="grid grid-cols-[1fr_1.05fr] items-start gap-6">
      <div className="flex flex-col gap-2">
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
        <In i={15} className="mt-2"><Card className="!p-3">
          <div className="text-lg font-bold">{P.secA.ca}</div>
          <div className="font-mono text-base">{P.secA.caOp}</div>
          <div className="text-base text-fg-muted">① {P.secA.caStep1}　② {P.secA.caStep2}</div>
          <div className="text-lg font-bold text-accent">{P.secA.caEnd}</div>
        </Card></In>
      </div>
      <div className="flex flex-col gap-3">
        <In i={9}><Card className="border-state-ok/60 shadow-glow">
          <div className="text-xl font-bold">{P.secA.curve}</div>
          <div className="mx-auto max-w-[520px]"><DetectCurve i={10} id="deck-curve-a" f={(n) => 1 - 2 ** (-0.75 * n)} nmax={16} ticks={[0, 4, 8, 12, 16]}
                       axis={P.secA.curveAxis} label={P.secA.curve} /></div>
          <div className="text-base text-fg-muted">{P.secA.curveNote}</div>
        </Card></In>
        <In i={12}><Card className="!p-4">
          <div className="text-xl font-bold">{P.secA.ir}</div>
          {/* 兩欄:說明固定兩行高,公式對齊在同一條基線 */}
          <div className="mt-2 grid grid-cols-2 gap-x-6">
            <div className="min-h-[3rem] text-base leading-snug text-fg-muted">{P.secA.irTwo}</div>
            <div className="min-h-[3rem] text-base leading-snug text-fg-muted">{P.secA.irOne}</div>
            <Formula big>P<sub>D</sub> = 1 − (1/2)<sup>c</sup></Formula>
            <Formula big>P<sub>D</sub> = 1 − (3/4)<sup>c</sup></Formula>
          </div>
          <div className="text-sm text-fg-faint">{P.secA.irNote}</div>
        </Card></In>
        <In i={16}><Src>{P.secA.src}</Src></In>
      </div>
    </div>
    </FitBox>
  );
}

export const SLIDES_A: { title: string; body: ReactNode }[] = [
  { title: P.chain.title, body: <ChainIntro /> },
  {
    title: P.flow.titleA1,
    body: (
      <div className="flex h-full gap-5">
        <div className="min-w-0 flex-1"><FitBox><SeqDiagram roomy steps={(P.flow.seqA as readonly SeqStep[]).slice(0, 6)} /></FitBox></div>
        <In i={0} className="flex w-[20rem] shrink-0 flex-col justify-center gap-3"><Card className="!p-3">{ClusterNote}</Card><Table1 /></In>
      </div>
    ),
  },
  {
    title: P.flow.titleA2,
    body: <FitBox><SeqDiagram roomy steps={(P.flow.seqA as readonly SeqStep[]).slice(6)} /></FitBox>,
  },
  { title: P.secA.title, body: <SecA /> },
  { title: P.eff.titleA, body: <EffSlide id="cluster_dual_chain" /> },
  { title: P.cmp.titleA, body: <CmpSlide t={PAPER_T5} /> },
];

// ---------------------------------------------------------------- 協定 B

function CaseTable() {
  const c = S.proto.case_chart;
  return (
    <Card className="!p-3">
      <div className="text-base text-fg-muted">{c.table}</div>
      <table className="mt-1 w-full border-collapse text-left text-base">
        <thead><tr className="border-b border-line text-fg-muted">
          <th className="py-0.5 pr-2 font-normal">{c.colBob}</th>
          <th className="py-0.5 pr-2 font-normal">{c.colAlice}</th>
          <th className="py-0.5 font-normal">{c.colRule}</th>
        </tr></thead>
        <tbody>
          {c.rows.map((r) => (
            <tr key={r.bob} className="border-b border-line/60">
              <td className="py-0.5 pr-2 font-mono text-actor-bob">{r.bob}</td>
              <td className="py-0.5 pr-2 text-actor-alice">{r.alice}</td>
              <td className="py-0.5 font-mono">{r.rule}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function SecB() {
  return (
    <div className="grid h-full grid-cols-2 gap-6">
      <div className="flex flex-col gap-2">
        <In i={1} className="text-xl font-bold">{P.secB.ir}</In>
        <Channel eve left={<Node who="alice" size="md" />} right={<Node who="bob" size="md" />} />
        <In i={2} className="text-lg text-fg-muted">{P.secB.irWhy}</In>
        <div className="deck-pop origin-left" style={delay(3)}><Formula big>P<sub>detected</sub> = 1 − (½)<sup>n/2</sup></Formula></div>
        <In i={4} className="max-w-[480px]">
          <DetectCurve i={5} id="deck-curve-b" f={(n) => 1 - 0.5 ** (n / 2)} nmax={40} ticks={[0, 10, 20, 30, 40]}
                       axis={P.secB.axisN} label={P.secB.ir} />
        </In>
        <div className="deck-alarm text-xl font-bold text-state-ok" style={delay(16)}>{P.secB.lim}</div>
      </div>
      <div className="flex flex-col gap-4">
        <In i={6}><Card>
          <div className="text-xl font-bold">{P.secB.ca}</div>
          <div className="mt-1 text-lg text-fg-muted">{P.secB.caWhy}</div>
          <Formula>{P.secB.ue}</Formula>
          <div className="text-lg text-fg-muted">{P.secB.ueMore}</div>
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
  );
}

export const SLIDES_B: { title: string; body: ReactNode }[] = [
  {
    title: P.flow.titleB,
    body: (
      <div className="flex h-full gap-6">
        <div className="min-w-0 flex-1"><FitBox><SeqDiagram roomy steps={P.flow.seqB as readonly SeqStep[]} /></FitBox></div>
        <In i={0} className="flex w-[26rem] flex-col justify-center"><CaseTable /></In>
      </div>
    ),
  },
  { title: P.secB.title, body: <SecB /> },
  { title: P.eff.titleB, body: <EffSlide id="case_chart" /> },
  { title: P.cmp.titleB, body: <CmpSlide t={PAPER_T2} /> },
];

// ---------------------------------------------------------------- 總結

export function Summary() {
  return (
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
  );
}
