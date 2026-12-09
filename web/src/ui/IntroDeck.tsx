import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { StatTile } from "./Panel";
import { fmt, S } from "./strings";

const D = S.deck;
/** 同一頁裡各區塊依序進場的間隔(ms) */
const STAGGER = 160;

type Sec = keyof typeof D.sections;
type Slide = { sec: Sec; title: string; body: ReactNode };

/**
 * Stage 等待開始時的開場簡報:一按換一頁,不自動播放、沒有暫停。
 * 背景 → QKD / SQKD / LQKD 的演進 → 協定 A、B 各自的流程、安全、效率、比較 → 接 Demo。
 * 進頁時該頁的區塊依序淡入;尊重減少動態(直接顯示)。純教學內容,不讀任何執行中的資料。
 * 公式與數字只放論文或 tests/ 裡有的;沒有的標「待補」。
 */
export function IntroDeck() {
  const [page, setPage] = useState(0);
  const last = SLIDES.length - 1;
  const go = useCallback((d: number) => setPage((p) => Math.min(last, Math.max(0, p + d))), [last]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      // 簡報筆送的是 PageUp / PageDown
      if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); go(1); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); go(-1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  const slide = SLIDES[page];
  return (
    <section className="flex h-full min-h-0 flex-col gap-4" aria-roledescription={D.label}>
      <div className="flex items-baseline gap-4">
        <span className="rounded-full border border-line px-3 py-0.5 text-base text-fg-muted">{D.sections[slide.sec]}</span>
        <span className="ml-auto font-mono text-base text-fg-faint">{page + 1} / {SLIDES.length}</span>
      </div>
      <h2 key={`t${page}`} className="deck-in font-display text-3xl font-bold leading-tight">{slide.title}</h2>
      <div key={page} className="min-h-0 flex-1 overflow-auto" aria-live="polite">{slide.body}</div>
      <nav className="flex items-center gap-3">
        <button type="button" disabled={page === 0} onClick={() => go(-1)}
                className="rounded-full border border-line px-5 py-1.5 text-lg text-fg-muted hover:text-fg-primary disabled:opacity-30">
          {D.prev}
        </button>
        <div className="flex flex-1 items-center justify-center gap-1.5">
          {SLIDES.map((s, i) => (
            <button key={i} type="button" onClick={() => setPage(i)} aria-label={fmt(D.page, { i: i + 1 })}
                    aria-current={i === page} title={D.sections[s.sec]}
                    className={`h-2 rounded-full transition-all ${i === page ? "w-8 bg-accent" : i < page ? "w-4 bg-accent/50" : "w-4 bg-bg-raised"}`} />
          ))}
        </div>
        <span className="text-sm text-fg-faint">{D.keys}</span>
        <button type="button" disabled={page === last} onClick={() => go(1)}
                className="btn-primary rounded-full px-5 py-1.5 text-lg font-bold disabled:opacity-30">
          {D.next}
        </button>
      </nav>
    </section>
  );
}

// ---------------------------------------------------------------- 小積木

/** 依序進場:第 i 塊晚 i × STAGGER 出現 */
function In({ i, children, className = "", style }: { i: number; children: ReactNode; className?: string; style?: CSSProperties }) {
  return <div className={`deck-in ${className}`} style={{ animationDelay: `${i * STAGGER}ms`, ...style }}>{children}</div>;
}

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-lg border border-line bg-bg-raised/50 p-5 ${className}`}>{children}</div>;
}

function Src({ children }: { children: ReactNode }) {
  return <div className="text-sm text-fg-faint">{D.src}:{children}</div>;
}

/** 論文還沒有、或版本未確認的內容:明確標「待補」,不放猜的數字 */
function Todo({ what, className = "" }: { what: string; className?: string }) {
  return (
    <div className={`flex items-center gap-3 rounded-lg border-2 border-dashed border-state-warn/60 px-5 py-4 text-lg ${className}`}>
      <span className="rounded-full bg-state-warn/20 px-3 py-0.5 font-bold text-state-warn">{D.todo}</span>
      <span className="text-fg-muted">{what}</span>
    </div>
  );
}

function Mark({ on }: { on: boolean }) {
  return on
    ? <span className="font-bold text-state-ok" aria-label={D.yes}>{D.yes}</span>
    : <span className="text-fg-faint" aria-label={D.no}>{D.no}</span>;
}

const ACTOR_BG = { alice: "bg-actor-alice", bob: "bg-actor-bob" } as const;
const ACTOR_TEXT = { alice: "text-actor-alice", bob: "text-actor-bob" } as const;
const ACTOR_EDGE = { alice: "border-actor-alice/60", bob: "border-actor-bob/60", both: "border-accent/60" } as const;

function Node({ who, role }: { who: "alice" | "bob"; role: string }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <span className={`inline-flex h-16 w-16 items-center justify-center rounded-full font-display text-2xl font-bold text-bg-base ${ACTOR_BG[who]}`}>
        {S.role[who][0]}
      </span>
      <span className={`text-lg font-bold ${ACTOR_TEXT[who]}`}>{S.role[who]}</span>
      <span className="text-base text-fg-muted">{role}</span>
    </div>
  );
}

function Chip({ children, off = false }: { children: ReactNode; off?: boolean }) {
  return (
    <span className={`rounded-full border px-3 py-1 text-lg ${off ? "border-line text-fg-faint line-through" : "border-accent/60 bg-accent/10"}`}>
      {children}
    </span>
  );
}

/** 往右長出來的箭頭(只動 transform) */
function Arrow({ i, label }: { i: number; label?: string }) {
  return (
    <div className="flex flex-1 flex-col items-center gap-1">
      {label && <In i={i} className="text-base text-fg-muted">{label}</In>}
      <div className="relative h-1 w-full">
        <div className="deck-grow absolute inset-0 rounded-full bg-accent-2" style={{ animationDelay: `${i * STAGGER}ms` }} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- 圖

/** 協定 B:P_detected = 1 − (½)^(n/2) 的曲線,線條由左往右畫出(遮罩 scaleX) */
function DetectCurve({ i }: { i: number }) {
  const W = 520, H = 240, L = 56, R = 16, T = 16, B = 44, NMAX = 40;
  const x = (n: number) => L + (n / NMAX) * (W - L - R);
  const y = (p: number) => T + (1 - p) * (H - T - B);
  const pts = Array.from({ length: NMAX + 1 }, (_, n) => `${x(n)},${y(1 - 0.5 ** (n / 2))}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={D.secB.ir}>
      <defs>
        {/* 遮罩只看亮度,白色 = 顯示;不是畫面色彩 */}
        <mask id="deck-curve-mask" maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={H}>
          <rect x={L} y={0} width={W - L} height={H} fill="white" className="deck-grow"
                style={{ transformBox: "view-box", transformOrigin: `${L}px 0px`, animationDelay: `${i * STAGGER}ms` }} />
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
      <text x={(L + W - R) / 2} y={H - 4} textAnchor="middle" className="fill-fg-muted text-sm">{D.secB.axisN}</text>
      <polyline points={pts} fill="none" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round"
                className="stroke-state-danger" mask="url(#deck-curve-mask)" />
    </svg>
  );
}

function Formula({ children, big = false }: { children: ReactNode; big?: boolean }) {
  return <div className={`font-mono ${big ? "text-2xl font-bold" : "text-lg"} leading-relaxed`}>{children}</div>;
}

/** 協定 A 竊聽錯誤率(論文表 3;數值同 tests/test_cluster_dual_chain_intercept.py 的 TABLE3) */
const TABLE3 = [
  { s: "(0, 0)", d: 1 / 2, q: 1 / 4, dl: "½", ql: "¼" },
  { s: "(0, 1)", d: 3 / 4, q: 1 / 2, dl: "¾", ql: "½" },
  { s: "(1, 0)", d: 3 / 4, q: 1 / 2, dl: "¾", ql: "½" },
  { s: "(1, 1)", d: 1 / 2, q: 1 / 4, dl: "½", ql: "¼" },
] as const;

function Bar({ i, frac, cls, label }: { i: number; frac: number; cls: string; label: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="relative h-5 flex-1 rounded-sm bg-bg-raised">
        <div className={`deck-grow absolute inset-y-0 left-0 rounded-sm ${cls}`}
             style={{ width: `${frac * 100}%`, animationDelay: `${i * STAGGER}ms` }} />
      </div>
      <span className="w-10 font-mono text-lg">{label}</span>
    </div>
  );
}

// ---------------------------------------------------------------- 共用頁型

function FlowSlide({ steps, aside }: { steps: readonly { who: string; t: string; d: string }[]; aside?: ReactNode }) {
  return (
    <div className="flex h-full gap-6">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="grid grid-cols-2 gap-3 pb-1 text-center text-lg font-bold">
          <span className="text-actor-alice">{D.flow.lanes.alice}</span>
          <span className="text-actor-bob">{D.flow.lanes.bob}</span>
        </div>
        {steps.map((st, k) => {
          const who = st.who as "alice" | "bob" | "both";
          const col = who === "alice" ? "col-start-1" : who === "bob" ? "col-start-2" : "col-span-2";
          return (
            <In key={k} i={k + 1} className="grid grid-cols-2 gap-3">
              <div className={`${col} flex gap-3 rounded-md border-l-4 ${ACTOR_EDGE[who]} bg-bg-raised/60 px-4 py-2`}>
                <span className="font-mono text-lg text-fg-faint">{k + 1}</span>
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

function CmpSlide() {
  return (
    <div className="flex flex-col gap-4">
      <In i={1}>
        <table className="w-full border-collapse text-left text-lg">
          <thead>
            <tr className="border-b border-line text-fg-muted">
              {D.cmp.cols.map((c) => <th key={c} className="px-3 py-2 font-normal">{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {[...D.cmp.rows, D.cmp.ours].map((r) => (
              <tr key={r} className={`border-b border-line/60 ${r === D.cmp.ours ? "font-bold text-accent" : ""}`}>
                <td className="px-3 py-2">{r}</td>
                {D.cmp.cols.slice(1).map((c) => <td key={c} className="px-3 py-2 text-state-warn">{D.todo}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </In>
      <In i={2}><Todo what={D.cmp.note} /></In>
    </div>
  );
}

// ---------------------------------------------------------------- 每一頁

const COST_MAX = 50; // 萬元,長條圖刻度上限

const SLIDES: Slide[] = [
  {
    sec: "bg", title: D.crypto.title,
    body: (
      <div className="flex h-full flex-col justify-center gap-8">
        <div className="grid grid-cols-2 gap-6">
          {D.crypto.algos.map((a, k) => (
            <In key={a.name} i={k + 1}><Card><div className="font-display text-2xl font-bold">{a.name}</div>
              <div className="text-xl text-fg-muted">{a.hard}</div></Card></In>
          ))}
        </div>
        <div className="flex items-center gap-4 text-xl">
          <In i={3}><Chip>{D.crypto.pub}</Chip></In>
          <Arrow i={4} label={D.crypto.lock} />
          <In i={5}><Chip>{D.crypto.priv}</Chip></In>
        </div>
        <In i={7} className="text-2xl font-bold text-state-danger">{D.crypto.turn}</In>
      </div>
    ),
  },
  {
    sec: "bg", title: D.news.title,
    body: (
      <div className="flex h-full flex-col gap-6">
        <ul className="flex flex-col gap-3">
          {D.news.points.map((p, k) => (
            <In key={k} i={k + 1}><li className="flex gap-3 text-xl"><span className="text-accent">●</span>{p}</li></In>
          ))}
        </ul>
        <div className="flex items-center gap-4">
          <In i={4}><Card className="text-center text-xl">{D.news.now}</Card></In>
          <Arrow i={5} />
          <In i={6}><Card className="border-state-danger/60 text-center text-xl font-bold text-state-danger">{D.news.later}</Card></In>
        </div>
        <In i={7}><Src>{D.news.src}</Src></In>
      </div>
    ),
  },
  {
    sec: "bg", title: D.paths.title,
    body: (
      <div className="flex h-full flex-col gap-5">
        <div className="grid flex-1 grid-cols-2 gap-6">
          <In i={1}><Card className="h-full">
            <div className="font-display text-2xl font-bold">{D.paths.pqc.name}</div>
            <div className="mt-2 text-xl">{D.paths.pqc.how}</div>
            <div className="mt-3 text-lg text-state-ok">＋ {D.paths.pqc.good}</div>
            <div className="mt-1 text-lg text-fg-muted">{D.paths.pqc.note}</div>
          </Card></In>
          <In i={2}><Card className="h-full border-accent/60">
            <div className="font-display text-2xl font-bold text-gradient">{D.paths.qkd.name}</div>
            <div className="mt-2 text-xl">{D.paths.qkd.how}</div>
            <div className="mt-3 text-lg text-state-ok">＋ {D.paths.qkd.good}</div>
            <div className="mt-1 text-lg text-state-danger">－ {D.paths.qkd.bad}</div>
          </Card></In>
        </div>
        <In i={4} className="text-2xl font-bold text-gradient">{D.paths.us}</In>
        <In i={5}><Src>{D.paths.src}</Src></In>
      </div>
    ),
  },
  {
    sec: "evo", title: D.qkd.title,
    body: (
      <div className="flex h-full flex-col justify-center gap-8">
        <div className="flex items-center gap-6">
          {(["alice", "bob"] as const).map((who, k) => (
            <In key={who} i={k * 2 + 1} className={`flex flex-col items-center gap-3 ${k === 1 ? "order-3" : ""}`}>
              <Node who={who} role={D.qkd.role} />
              <div className="grid grid-cols-2 gap-2">{D.qkd.caps.map((c) => <Chip key={c}>{c}</Chip>)}</div>
            </In>
          ))}
          <div className="order-2 flex flex-1"><Arrow i={2} /></div>
        </div>
        <In i={4} className="text-2xl font-bold text-state-danger">{D.qkd.note}</In>
      </div>
    ),
  },
  {
    sec: "evo", title: D.sqkd.title,
    body: (
      <div className="flex h-full gap-6">
        <div className="flex flex-1 flex-col gap-3">
          <In i={1} className="text-xl">{D.sqkd.lead}</In>
          <div className="text-base text-fg-faint">{D.sqkd.unit}</div>
          {D.sqkd.caps.map((c, k) => (
            <In key={c.name} i={k + 2} className="grid grid-cols-[10rem_1fr_7rem] items-center gap-3">
              <div className="flex flex-col"><span className="text-xl font-bold">{c.name}</span>
                <span className="text-sm text-fg-muted">{c.hw}</span></div>
              <div className="relative h-6 rounded-sm bg-bg-raised">
                <div className="deck-grow absolute inset-y-0 rounded-sm bg-accent"
                     style={{ left: `${(c.lo / COST_MAX) * 100}%`, width: `${((c.hi - c.lo) / COST_MAX) * 100}%`,
                              animationDelay: `${(k + 2) * STAGGER}ms` }} />
              </div>
              <span className="font-mono text-lg">{fmt(D.sqkd.range, { lo: c.lo, hi: c.hi })}{c.more ? D.sqkd.more : ""}</span>
            </In>
          ))}
          <In i={6} className="text-base text-fg-muted">{D.sqkd.note}</In>
        </div>
        <In i={7} className="flex w-80 flex-col justify-center">
          <Card className="border-state-warn/60">
            <div className="text-xl font-bold text-state-warn">{D.sqkd.mem}</div>
            <div className="mt-2 text-base text-fg-muted">{D.sqkd.memNote}</div>
          </Card>
        </In>
      </div>
    ),
  },
  {
    sec: "evo", title: D.kinds.title,
    body: (
      <div className="flex flex-col gap-6">
        <In i={1}>
          <table className="w-full border-collapse text-center text-xl">
            <thead><tr className="border-b border-line text-fg-muted">
              {D.kinds.cols.map((c, k) => <th key={c} className={`px-4 py-3 font-normal ${k === 0 ? "text-left" : ""}`}>{c}</th>)}
            </tr></thead>
            <tbody>
              {D.kinds.rows.map((r) => (
                <tr key={r.cap} className="border-b border-line/60">
                  <td className="px-4 py-3 text-left">{r.cap}</td>
                  <td className="px-4 py-3"><Mark on={r.a} /></td>
                  <td className="px-4 py-3"><Mark on={r.b} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </In>
        <In i={3} className="text-2xl font-bold text-state-danger">{D.kinds.note}</In>
      </div>
    ),
  },
  {
    sec: "evo", title: D.lqkd.title,
    body: (
      <div className="flex flex-col gap-5">
        <In i={1} className="flex flex-wrap items-center gap-3 text-xl">
          {D.lqkd.lead}{D.lqkd.bobCaps.map((c) => <Chip key={c}>{c}</Chip>)}
        </In>
        <In i={3}><Card className="border-accent/60">
          <div className="font-display text-2xl font-bold text-gradient">{D.lqkd.oursTitle}</div>
          <div className="mt-3 text-xl text-actor-alice">{D.lqkd.alice}</div>
          <div className="mt-1 text-xl text-actor-bob">{D.lqkd.bob}</div>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-lg">
            <span className="text-fg-muted">{D.lqkd.dropped}</span>
            {D.lqkd.drops.map((c) => <Chip key={c} off>{c}</Chip>)}
          </div>
        </Card></In>
        <In i={5} className="text-xl font-bold text-state-ok">{D.lqkd.oneWay}</In>
        <In i={6}><Src>{D.lqkd.src}</Src></In>
      </div>
    ),
  },
  // ---- 協定 A
  {
    sec: "a", title: D.flow.titleA,
    body: <FlowSlide steps={D.flow.a} aside={
      <In i={0} className="flex w-72 flex-col justify-center">
        <Card><div className="text-base text-fg-muted">{S.proto.cluster_dual_chain.resource}</div>
          <div className="mt-2 font-mono text-lg font-bold text-gradient">{D.flow.resource}</div>
          <div className="mt-2 text-sm text-fg-muted">{S.proto.cluster_dual_chain.order}</div></Card>
      </In>} />,
  },
  {
    sec: "a", title: D.secA.title,
    body: (
      <div className="flex flex-col gap-4">
        <In i={1} className="text-xl">{D.secA.fig}</In>
        <In i={1} className="flex gap-6 text-base text-fg-muted">
          <span className="flex items-center gap-2"><span className="inline-block h-3 w-6 rounded-sm bg-state-danger" />{S.sheet.t3Cols[1]}</span>
          <span className="flex items-center gap-2"><span className="inline-block h-3 w-6 rounded-sm bg-state-warn" />{S.sheet.t3Cols[2]}</span>
        </In>
        {TABLE3.map((r, k) => (
          <In key={r.s} i={k + 2} className="grid grid-cols-[6rem_1fr] items-center gap-3">
            <span className="font-mono text-lg text-fg-muted">{r.s}</span>
            <div className="flex flex-col gap-1">
              <Bar i={k + 2} frac={r.d} cls="bg-state-danger" label={r.dl} />
              <Bar i={k + 2} frac={r.q} cls="bg-state-warn" label={r.ql} />
            </div>
          </In>
        ))}
        <In i={6} className="text-2xl font-bold text-state-ok">{D.secA.claim}</In>
        <In i={7}><Todo what={D.secA.formula} /></In>
        <In i={8}><Src>{D.secA.src}</Src></In>
      </div>
    ),
  },
  {
    sec: "a", title: D.eff.titleA,
    body: (
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-2 gap-6">
          <In i={1}><StatTile big label={D.eff.prep} value="→ 1/8" /></In>
          <In i={2}><StatTile big label={D.eff.tx} value="→ 1/4" /></In>
        </div>
        <In i={3}><Todo what={D.eff.defs} /></In>
        <In i={4}><Src>{D.eff.srcA}</Src></In>
      </div>
    ),
  },
  { sec: "a", title: D.cmp.titleA, body: <CmpSlide /> },
  // ---- 協定 B
  {
    sec: "b", title: D.flow.titleB,
    body: <FlowSlide steps={D.flow.b} aside={
      <In i={0} className="flex w-[26rem] flex-col justify-center">
        <Card>
          <div className="text-base text-fg-muted">{S.proto.case_chart.table}</div>
          <table className="mt-2 w-full border-collapse text-left text-base">
            <thead><tr className="border-b border-line text-fg-muted">
              <th className="py-1 pr-2 font-normal">{S.proto.case_chart.colBob}</th>
              <th className="py-1 pr-2 font-normal">{S.proto.case_chart.colAlice}</th>
              <th className="py-1 font-normal">{S.proto.case_chart.colRule}</th>
            </tr></thead>
            <tbody>
              {S.proto.case_chart.rows.map((r) => (
                <tr key={r.bob} className="border-b border-line/60">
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
    sec: "b", title: D.secB.title,
    body: (
      <div className="grid h-full grid-cols-2 gap-6">
        <div className="flex flex-col gap-3">
          <In i={1} className="text-xl font-bold">{D.secB.ir}</In>
          <In i={1} className="text-base text-fg-muted">{D.secB.irWhy}</In>
          <In i={2}><Formula big>P<sub>detected</sub> = 1 − (½)<sup>n/2</sup></Formula></In>
          <In i={3}><DetectCurve i={3} /></In>
          <In i={5} className="text-xl font-bold text-state-ok">{D.secB.lim}</In>
        </div>
        <div className="flex flex-col gap-4">
          <In i={6}><Card>
            <div className="text-xl font-bold">{D.secB.ca}</div>
            <div className="mt-1 text-base text-fg-muted">{D.secB.caWhy}</div>
            <Formula>{D.secB.ue}</Formula>
            <div className="text-base text-fg-muted">{D.secB.ueMore}</div>
            <div className="mt-2 font-mono text-lg font-bold text-accent">{D.secB.cond}</div>
          </Card></In>
          <In i={7}><Todo what={D.secB.caMore} /></In>
          <In i={8}><Card>
            <div className="text-xl font-bold">{D.secB.trojan}</div>
            <div className="mt-1 text-lg text-fg-muted">{D.secB.trojanWhy}</div>
          </Card></In>
          <In i={9}><Src>{D.secB.src}</Src></In>
        </div>
      </div>
    ),
  },
  { sec: "b", title: D.eff.titleB, body: <In i={1}><Todo what={D.eff.todoB} /></In> },
  { sec: "b", title: D.cmp.titleB, body: <CmpSlide /> },
  {
    sec: "demo", title: D.end.title,
    body: (
      <div className="flex h-full flex-col items-start justify-center gap-4">
        <In i={1} className="text-3xl font-bold text-actor-eve">{D.end.lead} →</In>
        <In i={2} className="text-2xl text-fg-muted">{D.end.sub}</In>
      </div>
    ),
  },
];
