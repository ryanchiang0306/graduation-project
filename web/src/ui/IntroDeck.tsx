import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  Channel, CountUp, CrackLock, DeckStyleCtx, DeckTitle, DropChip, Envelope, LitChip, Node, RunnerDot, STAGGER, TravelOnce,
  useDeckStyle, useFlowWalker,
} from "./deckFx";
import { fmt, S } from "./strings";
import { deckVars, type DeckStyle } from "./tokens";

const D = S.deck;

type Sec = keyof typeof D.sections;
type Slide = { sec: Sec; title: string; body: ReactNode };

/**
 * Stage 等待開始時的開場簡報:一按換一頁,不自動翻頁、沒有暫停。
 * 背景 → QKD / SQKD / LQKD 的演進 → 協定 A、B 各自的流程、安全、效率、比較 → 接 Demo。
 * 進頁時整頁滑入、標題逐字浮現,各頁有自己的動畫(光子、糾纏線、流程光點、數字跳動、鎖裂開…);
 * 尊重減少動態(直接顯示終點)。純教學內容,不讀任何執行中的資料。
 * 公式與數字只放論文或 tests/ 裡有的;沒有的標「待補」。
 * onEnd:是否在最後一頁(Stage 用來決定 QR code 何時滑出來)。
 */
/** 協定標籤選單:href = Alice / Bob 畫面網址;pick = 把下次要跑的協定切到這一段 */
export type PartyLinks = { href: (who: "alice" | "bob") => string; pick: (protocol: string) => void };

export function IntroDeck({ onEnd, qr, party }: {
  onEnd?: (atEnd: boolean) => void;
  qr?: ReactNode;
  /** 按協定段落的標籤 → 新分頁開這個協定的 Alice / Bob 畫面(網址與切協定由 Stage 提供) */
  party?: PartyLinks;
}) {
  const [page, setPage] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [style, setStyle] = useState<DeckStyle>(() => (localStorage.getItem(STYLE_KEY) === "plate" ? "plate" : "neon"));
  const flip = () => setStyle((s) => {
    const next = s === "neon" ? "plate" : "neon";
    localStorage.setItem(STYLE_KEY, next);
    return next;
  });
  const last = SLIDES.length - 1;
  const goto = useCallback((p: number) => {
    setPage((cur) => {
      const next = Math.min(last, Math.max(0, p));
      if (next !== cur) setDir(next > cur ? 1 : -1);
      return next;
    });
  }, [last]);
  const go = useCallback((d: number) => setPage((cur) => {
    const next = Math.min(last, Math.max(0, cur + d));
    if (next !== cur) setDir(d > 0 ? 1 : -1);
    return next;
  }), [last]);

  useEffect(() => { onEnd?.(page === last); }, [page, last, onEnd]);
  useEffect(() => () => onEnd?.(false), [onEnd]);

  // 版面固定排在 DESIGN_W × DESIGN_H,再整塊等比縮放、置中到外框:
  // 視窗多小、全螢幕多大,字的相對位置都一樣,不會疊在一起或被切掉
  const root = useRef<HTMLElement>(null);
  const [fit, setFit] = useState({ s: 1, x: 0, y: 0 });
  useLayoutEffect(() => {
    const el = root.current;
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

  // 全螢幕(像 YouTube 右下角的按鈕;F 切換、Esc 離開)
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement != null && document.fullscreenElement === root.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFull = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.current?.requestFullscreen?.();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      // 簡報筆送的是 PageUp / PageDown
      if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); go(1); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); go(-1); }
      else if (e.key === "f" || e.key === "F") { e.preventDefault(); toggleFull(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, toggleFull]);

  const slide = SLIDES[page];
  // 全螢幕時外面的 QR 面板看不到,最後一頁改在簡報裡滑出 QR code
  const qrIn = full && page === last && qr != null;
  // 01:放大衝入/橫甩/直甩輪流;02:硬切(從 1.03 倍縮回,不閃白、不震動)
  const enter = style === "plate" ? "deck-cut"
    : ["deck-zoom", dir > 0 ? "deck-whip-next" : "deck-whip-prev", "deck-whip-y"][page % 3];
  return (
    <DeckStyleCtx.Provider value={style}>
    {/* 蓋住外層卡片的內距,整塊換成這個風格的底;全螢幕時就是這一塊 */}
    <section ref={root} className={`deck-root deck-${style} relative isolate -m-8 h-[calc(100%+4rem)] overflow-hidden rounded-lg text-fg-primary`}
             style={{ ...deckVars(style), fontFamily: "var(--tk-font-sans)" } as CSSProperties}
             aria-roledescription={D.label}>
      <div aria-hidden key={`bg${style}${slide.sec}`}
           className={`deck-fade absolute inset-0 -z-10 ${style === "neon" ? "deck-bg-neon" : "deck-bg-plate"}`}
           style={{ ["--deck-glow" as string]: GLOW[slide.sec] }} />
      <div className="absolute flex flex-col gap-4 p-8"
           style={{ width: DESIGN_W, height: DESIGN_H, left: fit.x, top: fit.y,
                    transform: `scale(${fit.s})`, transformOrigin: "0 0" }}>
        <div className="flex items-center gap-4">
          <SectionTag key={`s${slide.sec}`} sec={slide.sec} plate={style === "plate"} party={party} />
          <button type="button" onClick={flip} title={D.style.hint}
                  className="rounded-full border border-accent/60 px-3 py-0.5 text-base text-accent hover:bg-accent/10">
            {D.style[style]} ⇄
          </button>
          <span className="ml-auto font-mono text-base text-fg-faint">{page + 1} / {SLIDES.length}</span>
        </div>
        <div key={`${page}-${style}`} className={`flex min-h-0 flex-1 flex-col gap-4 ${enter} ${qrIn ? "pr-[22rem]" : ""}`}>
          <h2 className={`font-display text-3xl font-bold leading-tight ${style === "plate" ? "font-extrabold" : "deck-neon-title"}`}>
            <DeckTitle text={slide.title} />
          </h2>
          <div className="min-h-0 flex-1 overflow-auto" aria-live="polite">{slide.body}</div>
        </div>
        <nav className="flex items-center gap-3">
          <button type="button" disabled={page === 0} onClick={() => go(-1)}
                  className="rounded-full border border-line px-5 py-1.5 text-lg text-fg-muted hover:text-fg-primary disabled:opacity-30">
            {D.prev}
          </button>
          <div className="flex flex-1 items-center justify-center gap-1.5">
            {SLIDES.map((s, i) => (
              <button key={i} type="button" onClick={() => goto(i)} aria-label={fmt(D.page, { i: i + 1 })}
                      aria-current={i === page} title={D.sections[s.sec]}
                      className={`h-2 rounded-full transition-all ${i === page ? "w-8 bg-accent" : i < page ? "w-4 bg-accent/50" : "w-4 bg-bg-raised"}`} />
            ))}
          </div>
          <span className="text-sm text-fg-faint">{D.keys}</span>
          <button type="button" disabled={page === last} onClick={() => go(1)}
                  className="btn-primary rounded-full px-5 py-1.5 text-lg font-bold disabled:opacity-30">
            {D.next}
          </button>
          <button type="button" onClick={toggleFull} aria-label={full ? D.exitFull : D.full} title={full ? D.exitFull : D.full}
                  className="ml-1 inline-flex h-10 w-10 items-center justify-center rounded-md text-fg-muted hover:bg-bg-raised hover:text-fg-primary">
            <FullIcon exit={full} />
          </button>
        </nav>
        {qrIn && (
          <div className="deck-qr-in absolute right-10 top-1/2 flex w-80 -translate-y-1/2 flex-col items-center gap-3 rounded-lg border border-line bg-bg-panel p-6 shadow-glow">
            <span aria-hidden className="deck-glow pointer-events-none absolute -inset-1 rounded-lg border-2 border-actor-eve shadow-glow" />
            {qr}
          </div>
        )}
      </div>
    </section>
    </DeckStyleCtx.Provider>
  );
}

/** 協定段落對應的協定 id */
const SEC_PROTOCOL: Partial<Record<Sec, string>> = { a: "cluster_dual_chain", b: "case_chart" };

/** 左上角的段落標籤,每一頁都可以點:選 Alice 或 Bob 在新分頁開啟。
 *  協定 A / B 的段落只列這個協定;其他段落兩個協定都列 */
function SectionTag({ sec, plate, party }: { sec: Sec; plate: boolean; party?: PartyLinks }) {
  const [open, setOpen] = useState(false);
  const cls = `deck-pop rounded-full border border-line px-3 py-0.5 text-base text-fg-muted ${plate ? "font-mono uppercase tracking-widest" : ""}`;
  if (!party) return <span className={cls}>{D.sections[sec]}</span>;
  const only = SEC_PROTOCOL[sec];
  const items = (only ? [only] : [SEC_PROTOCOL.a!, SEC_PROTOCOL.b!]).flatMap((protocol) =>
    (["alice", "bob"] as const).map((who) => ({ protocol, who })));
  const protoName = (id: string) => (id === SEC_PROTOCOL.a ? D.sections.a : D.sections.b);
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} title={D.party.menu} aria-expanded={open}
              className={`${cls} border-accent/60 text-fg-primary hover:bg-accent/10`}>
        {D.sections[sec]} ▾
      </button>
      {open && (
        <>
          <button type="button" aria-hidden tabIndex={-1} className="fixed inset-0 z-10 cursor-default" onClick={() => setOpen(false)} />
          <div className="deck-pop absolute left-0 top-full z-20 mt-2 flex min-w-64 origin-top-left flex-col gap-1 rounded-lg border border-line bg-bg-panel p-2 shadow-glow">
            {items.map(({ protocol, who }, k) => (
              // 用真的連結開新分頁:使用者點的連結不會被擋(window.open 可能被擋或開在全螢幕後面)
              <a key={`${protocol}-${who}`} href={party.href(who)} target="_blank" rel="noopener noreferrer"
                 // 選單晚一點才關:同一個點擊裡就把連結拿掉,瀏覽器可能不會跟著開
                 onClick={() => { party.pick(protocol); window.setTimeout(() => setOpen(false), 0); }}
                 className={`block rounded-md px-4 py-2 text-left text-lg font-bold hover:bg-bg-raised ${who === "alice" ? "text-actor-alice" : "text-actor-bob"}`}>
                {!only && k % 2 === 0 && <span className="mb-1 block text-sm font-normal text-fg-faint">{protoName(protocol)}</span>}
                {fmt(D.party.open, { who: S.role[who] })}
              </a>
            ))}
            <span className="px-4 pb-1 text-sm text-fg-faint">{D.party.hint}</span>
          </div>
        </>
      )}
    </div>
  );
}

/** 全螢幕圖示:四個角往外(進入)/往內(離開) */
function FullIcon({ exit }: { exit: boolean }) {
  const d = exit
    ? "M9 3v6H3 M15 3v6h6 M9 21v-6H3 M15 21v-6h6"
    : "M3 9V3h6 M21 9V3h-6 M3 15v6h6 M21 15v6h-6";
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

/** 簡報的設計尺寸(16:9);實際顯示時整塊等比縮放 */
const DESIGN_W = 1600;
const DESIGN_H = 900;
const STYLE_KEY = "lqkd-deck-style";
/** 01 霓虹圖示風:光暈跟著段落換色 */
const GLOW: Record<Sec, string> = {
  cover: "var(--tk-accent-2)", bg: "var(--tk-state-danger)", evo: "var(--tk-accent)",
  a: "var(--tk-actor-alice)", b: "var(--tk-actor-bob)", demo: "var(--tk-actor-eve)",
};

// ---------------------------------------------------------------- 小積木

/** 依序進場:第 i 塊晚 i × STAGGER 出現 */
function In({ i, children, className = "", style }: { i: number; children: ReactNode; className?: string; style?: CSSProperties }) {
  return <div className={`deck-in ${className}`} style={{ animationDelay: `${i * STAGGER}ms`, ...style }}>{children}</div>;
}

const delay = (i: number): CSSProperties => ({ animationDelay: `${i * STAGGER}ms` });

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-lg border border-line bg-bg-raised/50 p-5 ${className}`}>{children}</div>;
}

function Src({ children }: { children: ReactNode }) {
  const style = useDeckStyle();
  // 02:一本正經的註腳
  return style === "plate"
    ? <div className="border-t border-line pt-1 font-mono text-sm text-fg-faint"><sup>¹</sup> {D.src}:{children}</div>
    : <div className="text-sm text-fg-faint">{D.src}:{children}</div>;
}


function Mark({ on, i }: { on: boolean; i: number }) {
  return on
    ? <span className="deck-pop inline-block font-bold text-state-ok" style={delay(i)} aria-label={D.yes}>{D.yes}</span>
    : <span className="deck-pop inline-block text-fg-faint" style={delay(i)} aria-label={D.no}>{D.no}</span>;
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
        <div className="deck-grow absolute inset-0 rounded-full bg-accent-2" style={delay(i)} />
      </div>
    </div>
  );
}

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
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={D.secB.ir}>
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
      <text x={(L + W - R) / 2} y={H - 4} textAnchor="middle" className="fill-fg-muted text-sm">{D.secB.axisN}</text>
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

function FlowSlide({ steps, aside }: { steps: readonly { who: string; t: string; d: string }[]; aside?: ReactNode }) {
  const walk = useFlowWalker(steps.length, (steps.length + 2) * STAGGER + 500);
  return (
    <div className="flex h-full gap-6">
      <div ref={walk.box} className="relative flex min-w-0 flex-1 flex-col gap-2 pl-4">
        {walk.dot}
        <div className="grid grid-cols-2 gap-3 pb-1 text-center text-lg font-bold">
          <span className="text-actor-alice">{D.flow.lanes.alice}</span>
          <span className="text-actor-bob">{D.flow.lanes.bob}</span>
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
  const c = D.cmp;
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
  const c = D.cmp;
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
  const e = D.eff;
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

const COST_MAX = 50; // 萬元,長條圖刻度上限

function Cover() {
  const style = useDeckStyle();
  const c = D.cover;
  if (style === "plate") {
    return (
      <div className="flex h-full flex-col justify-end gap-6 pb-4">
        <div className="deck-type font-display text-3xl font-extrabold" style={delay(2)}>{c.school} {c.dept}</div>
        <div className="grid max-w-3xl grid-cols-[10rem_1fr] gap-x-6 gap-y-3 border-t border-line pt-4 text-2xl">
          {[[c.advisorLabel, c.advisor], [c.teamLabel, c.team.join("・")]].map(([k, v], i) => (
            <div key={k} className="contents">
              <span className="deck-type font-mono text-lg uppercase tracking-widest text-fg-muted" style={delay(4 + i * 2)}>{k}</span>
              <span className="deck-type font-bold" style={delay(5 + i * 2)}>{v}</span>
            </div>
          ))}
        </div>
        <div className="flex">
          <span className="deck-stamp inline-block -rotate-3 border-2 border-accent px-4 py-1 font-mono text-xl font-bold tracking-widest text-accent" style={delay(9)}>
            {c.kind}
          </span>
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col items-center justify-center gap-8 text-center">
      <div className="deck-pop font-display text-3xl font-bold text-gradient" style={delay(3)}>{c.school} {c.dept}</div>
      <div className="flex items-center gap-10 text-2xl">
        <div className="deck-pop flex flex-col items-center gap-1" style={delay(5)}>
          <span className="text-lg text-fg-muted">{c.advisorLabel}</span>
          <span className="font-bold">{c.advisor}</span>
        </div>
        <div className="h-12 w-px bg-line" />
        <div className="deck-pop flex flex-col items-center gap-1" style={delay(7)}>
          <span className="text-lg text-fg-muted">{c.teamLabel}</span>
          <span className="font-bold">{c.team.join("・")}</span>
        </div>
      </div>
      <div className="deck-pop rounded-full border border-accent/60 px-5 py-1 text-xl text-accent shadow-glow" style={delay(9)}>{c.kind}</div>
    </div>
  );
}

const SLIDES: Slide[] = [
  { sec: "cover", title: D.cover.title, body: <Cover /> },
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
          <In i={5}><CrackLock at={7} /></In>
          <Arrow i={6} />
          <In i={7}><Chip>{D.crypto.priv}</Chip></In>
        </div>
        <div className="deck-alarm text-2xl font-bold text-state-danger" style={delay(14)}>{D.crypto.turn}</div>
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
          <TravelOnce i={5}><Envelope /></TravelOnce>
          <div className="deck-alarm" style={delay(16)}>
            <Card className="border-state-danger/60 text-center text-xl font-bold text-state-danger shadow-glow">{D.news.later}</Card>
          </div>
        </div>
        <In i={17}><Src>{D.news.src}</Src></In>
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
          <In i={3}><Card className="h-full border-accent/60 shadow-glow">
            <div className="font-display text-2xl font-bold text-gradient">{D.paths.qkd.name}</div>
            <div className="mt-2 text-xl">{D.paths.qkd.how}</div>
            <div className="mt-3 text-lg text-state-ok">＋ {D.paths.qkd.good}</div>
            <div className="deck-alarm mt-1 text-lg font-bold text-state-danger" style={delay(6)}>－ {D.paths.qkd.bad}</div>
          </Card></In>
        </div>
        <div className="deck-pop origin-left text-2xl font-bold text-gradient" style={delay(9)}>{D.paths.us}</div>
        <In i={10}><Src>{D.paths.src}</Src></In>
      </div>
    ),
  },
  {
    sec: "evo", title: D.qkd.title,
    body: (
      <div className="flex h-full flex-col justify-center gap-8">
        <Channel
          left={<div className="flex flex-col items-center gap-3"><Node who="alice" role={D.qkd.role} />
            <div className="grid grid-cols-2 gap-2">{D.qkd.caps.map((c, k) => <LitChip key={c} i={k + 2}>{c}</LitChip>)}</div></div>}
          right={<div className="flex flex-col items-center gap-3"><Node who="bob" role={D.qkd.role} />
            <div className="grid grid-cols-2 gap-2">{D.qkd.caps.map((c, k) => <LitChip key={c} i={k + 6}>{c}</LitChip>)}</div></div>} />
        <div className="deck-alarm text-2xl font-bold text-state-danger" style={delay(11)}>{D.qkd.note}</div>
      </div>
    ),
  },
  {
    sec: "evo", title: D.sqkd.title,
    body: (
      <div className="flex h-full flex-col gap-4">
        <Channel photons={2}
          left={<Node who="alice" role={D.sqkd.quantum} size="md" />}
          right={<div className="flex items-center gap-4"><Node who="bob" role={D.sqkd.classical} size="md" />
            <div className="grid grid-cols-2 gap-2">{D.sqkd.caps.map((c, k) => <LitChip key={c.name} i={k + 2}>{c.name}</LitChip>)}</div></div>} />
        <div className="flex min-h-0 flex-1 gap-6">
          <div className="flex flex-1 flex-col gap-2">
            <In i={6} className="text-xl font-bold">{D.sqkd.lead}</In>
            <In i={6} className="text-base text-fg-faint">{D.sqkd.unit}</In>
            {D.sqkd.caps.map((c, k) => (
              <In key={c.name} i={k + 7} className="grid grid-cols-[10rem_1fr_8rem] items-center gap-3">
                <div className="flex flex-col"><span className="text-xl font-bold">{c.name}</span>
                  <span className="text-sm text-fg-muted">{c.hw}</span></div>
                <div className="relative h-6 rounded-sm bg-bg-raised">
                  <div className="deck-grow absolute inset-y-0 rounded-sm bg-accent"
                       style={{ left: `${(c.lo / COST_MAX) * 100}%`, width: `${((c.hi - c.lo) / COST_MAX) * 100}%`, ...delay(k + 7) }} />
                </div>
                <span className="text-lg">
                  <CountUp to={c.lo} delay={(k + 7) * STAGGER} decimals={c.lo < 1 ? 1 : 0} />–<CountUp to={c.hi} delay={(k + 7) * STAGGER} /> {D.sqkd.memUnit}{c.more ? D.sqkd.more : ""}
                </span>
              </In>
            ))}
            <In i={11} className="text-base text-fg-muted">{D.sqkd.note}</In>
          </div>
          <div className="deck-alarm flex w-80 flex-col justify-center" style={delay(12)}>
            <Card className="border-state-warn/60 shadow-glow">
              <div className="text-lg font-bold text-state-warn">{D.sqkd.memHead}</div>
              <div className="text-lg">{D.sqkd.memUsd}</div>
              <div className="mt-1 font-display text-3xl font-bold text-state-warn">
                {D.sqkd.memTwd} <CountUp to={320} delay={12 * STAGGER} dur={1400} /> {D.sqkd.memUnit}
              </div>
              <div className="mt-2 text-base text-fg-muted">{D.sqkd.memNote}</div>
            </Card>
          </div>
        </div>
      </div>
    ),
  },
  {
    sec: "evo", title: D.kinds.title,
    body: (
      <div className="flex flex-col gap-6">
        <table className="w-full border-collapse text-center text-xl">
          <thead><tr className="deck-in border-b border-line text-fg-muted" style={delay(1)}>
            {D.kinds.cols.map((c, k) => <th key={c} className={`px-4 py-3 font-normal ${k === 0 ? "text-left" : ""}`}>{c}</th>)}
          </tr></thead>
          <tbody>
            {D.kinds.rows.map((r, k) => (
              <tr key={r.cap} className="deck-in border-b border-line/60" style={delay(k * 2 + 2)}>
                <td className="px-4 py-3 text-left">{r.cap}</td>
                <td className="px-4 py-3"><Mark on={r.a} i={k * 2 + 3} /></td>
                <td className="px-4 py-3"><Mark on={r.b} i={k * 2 + 4} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="deck-alarm text-2xl font-bold text-state-danger" style={delay(12)}>{D.kinds.note}</div>
      </div>
    ),
  },
  {
    sec: "evo", title: D.lqkd.title,
    body: (
      <div className="flex flex-col gap-4">
        <Channel thread photons={2}
          left={<div className="flex w-56 flex-col items-center gap-1"><Node who="alice" role={D.sqkd.quantum} size="md" /></div>}
          right={<div className="flex items-center gap-4"><Node who="bob" role={D.sqkd.classical} size="md" />
            <div className="flex max-w-md flex-wrap gap-2">
              <LitChip i={2}>{D.lqkd.keep}</LitChip>
              {D.lqkd.drop.map((c, k) => <DropChip key={c} i={k + 3} dropAt={7 + k * 2}>{c}</DropChip>)}
              <LitChip i={14} tone="add">{D.lqkd.add}</LitChip>
            </div></div>} />
        <In i={1} className="text-base text-accent-2">{D.lqkd.entangled}</In>
        <div className="deck-alarm text-xl font-bold" style={delay(15)}>{D.lqkd.morph}</div>
        <In i={16}><Card className="border-accent/60">
          <div className="font-display text-2xl font-bold text-gradient">{D.lqkd.oursTitle}</div>
          <div className="mt-2 text-xl text-actor-alice">{D.lqkd.alice}</div>
          <div className="mt-1 text-xl text-actor-bob">{D.lqkd.bob}</div>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-lg">
            <span className="text-fg-muted">{D.lqkd.dropped}</span>
            {D.lqkd.drops.map((c) => <Chip key={c} off>{c}</Chip>)}
          </div>
        </Card></In>
        <In i={18} className="text-xl font-bold text-state-ok">{D.lqkd.oneWay}</In>
        <In i={19}><Src>{D.lqkd.src}</Src></In>
      </div>
    ),
  },
  // ---- 協定 A
  {
    sec: "a", title: D.flow.titleA,
    body: <FlowSlide steps={D.flow.a} aside={
      <In i={0} className="flex w-72 flex-col justify-center">
        <Card className="shadow-glow"><div className="text-base text-fg-muted">{S.proto.cluster_dual_chain.resource}</div>
          <div className="mt-2 font-mono text-lg font-bold text-gradient">{D.flow.resource}</div>
          <div className="mt-2 text-sm text-fg-muted">{S.proto.cluster_dual_chain.order}</div></Card>
      </In>} />,
  },
  {
    sec: "a", title: D.secA.title,
    body: (
      <div className="grid h-full grid-cols-[1.1fr_1fr] gap-6">
        <div className="flex flex-col gap-2">
          <Channel eve left={<Node who="alice" size="md" />} right={<Node who="bob" size="md" />} />
          <In i={1} className="text-lg">{D.secA.fig}</In>
          <In i={1} className="flex gap-6 text-base text-fg-muted">
            <span className="flex items-center gap-2"><span className="inline-block h-3 w-6 rounded-sm bg-state-danger" />{S.sheet.t3Cols[1]}</span>
            <span className="flex items-center gap-2"><span className="inline-block h-3 w-6 rounded-sm bg-state-warn" />{S.sheet.t3Cols[2]}</span>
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
          <div className="deck-alarm text-xl font-bold text-state-ok" style={delay(8)}>{D.secA.claim}</div>
        </div>
        <div className="flex flex-col gap-4">
          <In i={9}><Card>
            <div className="text-xl font-bold">{D.secA.ir}</div>
            <div className="mt-2 text-base text-fg-muted">{D.secA.irTwo}</div>
            <Formula big>P<sub>D</sub> = 1 − (1/2)<sup>c</sup></Formula>
            <div className="mt-1 text-base text-fg-muted">{D.secA.irOne}</div>
            <Formula big>P<sub>D</sub> = 1 − (3/4)<sup>c</sup></Formula>
            <div className="mt-1 text-sm text-fg-faint">{D.secA.irNote}</div>
          </Card></In>
          <In i={11}><Card>
            <div className="text-xl font-bold">{D.secA.ca}</div>
            <div className="mt-1 font-mono text-base">{D.secA.caOp}</div>
            <div className="mt-2 text-base text-fg-muted">① {D.secA.caStep1}</div>
            <div className="mt-1 text-base text-fg-muted">② {D.secA.caStep2}</div>
            <div className="deck-alarm mt-2 text-lg font-bold text-accent" style={delay(14)}>{D.secA.caEnd}</div>
          </Card></In>
          <In i={15}><Src>{D.secA.src}</Src></In>
        </div>
      </div>
    ),
  },
  {
    sec: "a", title: D.eff.titleA,
    body: <EffSlide note={D.eff.noteA} steps={[
      { label: D.eff.raw, set: D.eff.rawSet, frac: 1 / 2, value: "1/2" },
      { label: D.eff.afterA1, set: D.eff.afterA1Set, frac: 1 / 4, value: "1/4" },
      { label: D.eff.afterA2, set: D.eff.afterA2Set, frac: 1 / 8, value: "1/8" },
    ]} />,
  },
  { sec: "a", title: D.cmp.titleA, body: <CmpA /> },
  // ---- 協定 B
  {
    sec: "b", title: D.flow.titleB,
    body: <FlowSlide steps={D.flow.b} aside={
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
    sec: "b", title: D.secB.title,
    body: (
      <div className="grid h-full grid-cols-2 gap-6">
        <div className="flex flex-col gap-2">
          <In i={1} className="text-xl font-bold">{D.secB.ir}</In>
          <Channel eve left={<Node who="alice" size="md" />} right={<Node who="bob" size="md" />} />
          <In i={2} className="text-base text-fg-muted">{D.secB.irWhy}</In>
          <div className="deck-pop origin-left" style={delay(3)}><Formula big>P<sub>detected</sub> = 1 − (½)<sup>n/2</sup></Formula></div>
          <In i={4} className="max-w-[620px]"><DetectCurve i={5} /></In>
          <div className="deck-alarm text-xl font-bold text-state-ok" style={delay(16)}>{D.secB.lim}</div>
        </div>
        <div className="flex flex-col gap-4">
          <In i={6}><Card>
            <div className="text-xl font-bold">{D.secB.ca}</div>
            <div className="mt-1 text-base text-fg-muted">{D.secB.caWhy}</div>
            <Formula>{D.secB.ue}</Formula>
            <div className="text-base text-fg-muted">{D.secB.ueMore}</div>
            <div className="deck-pop mt-2 origin-left font-mono text-lg font-bold text-accent" style={delay(9)}>{D.secB.cond}</div>
          </Card></In>
          <div className="deck-alarm text-lg font-bold text-accent" style={delay(10)}>{D.secB.caEnd}</div>
          <In i={11}><Card>
            <div className="text-xl font-bold">{D.secB.trojan}</div>
            <div className="mt-1 text-lg text-fg-muted">{D.secB.trojanWhy}</div>
          </Card></In>
          <In i={12}><Src>{D.secB.src}</Src></In>
        </div>
      </div>
    ),
  },
  {
    sec: "b", title: D.eff.titleB,
    body: <EffSlide note={D.eff.noteB} steps={[
      { label: D.eff.raw, set: D.eff.rawSet, frac: 1 / 2, value: "1/2" },
      { label: D.eff.afterB, set: D.eff.afterBSet, frac: 1 / 4, value: "1/4" },
    ]} />,
  },
  { sec: "b", title: D.cmp.titleB, body: <CmpB /> },
  {
    sec: "demo", title: D.end.title,
    body: (
      <div className="flex h-full flex-col items-start justify-center gap-4">
        <div className="deck-pop origin-left text-3xl font-bold text-actor-eve" style={delay(2)}>
          {D.end.lead} <span className="deck-nudge">→</span>
        </div>
        <In i={4} className="text-2xl text-fg-muted">{D.end.sub}</In>
      </div>
    ),
  },
];
