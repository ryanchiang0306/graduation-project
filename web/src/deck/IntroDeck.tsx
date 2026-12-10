import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  Channel, CountUp, CrackLock, DeckStyleCtx, DeckTitle, DropChip, Envelope, LitChip, Node, STAGGER, TravelOnce,
  useDeckStyle,
} from "./deckFx";
import { SLIDES_A, SLIDES_B, Summary } from "./ProtocolSlides";
import logoNstc from "./logos/nstc.svg";
import logoCisc from "./logos/cisc2026.png";
import logoEpj from "./logos/epjqt-cover.webp";
import { fmt, S } from "../ui/strings";
import { deckVars, type DeckStyle } from "../ui/tokens";

const D = S.deck;

type Sec = keyof typeof D.sections;
type Slide = { sec: Sec; title: string; body: ReactNode };

/**
 * 開場簡報(獨立頁面,入口 web/deck.html,建置到 repo 根目錄的 deck/):一按換一頁,不自動翻頁、沒有暫停。
 * 背景(數學難題 → 數學弱點 → QKD 的出現)→ QKD 簡介 → QKD / SQKD / LQKD 的演進 → 研究方法
 * → 協定一(流程、安全、效率、比較)→ 換監控畫面 Demo ① → 協定二(同四頁)→ Demo ② → 總結(ProtocolSlides.tsx)。
 * 進頁時整頁滑入、標題逐字浮現,各頁有自己的動畫(光子、糾纏線、數字跳動、鎖裂開…);
 * 尊重減少動態(直接顯示終點)。純教學內容,不讀任何執行中的資料。
 * 公式與數字只放論文或 tests/ 裡有的;沒有的標「待補」。
 */
export function IntroDeck() {
  const [page, setPage] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  // 按 D:整個畫面蓋上「Demo」,切去現場 Demo 時用;再按一次回到原頁
  const [demo, setDemo] = useState(false);
  const [style, setStyle] = useState<DeckStyle>(() => (loadStyle() === "plate" ? "plate" : "neon"));
  const flip = () => setStyle((s) => {
    const next = s === "neon" ? "plate" : "neon";
    try { localStorage.setItem(STYLE_KEY, next); } catch { /* 有些環境(file://、隱私模式)不給用 localStorage:不記就好 */ }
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
      else if (e.key === "d" || e.key === "D") { e.preventDefault(); setDemo((v) => !v); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, toggleFull]);

  const slide = SLIDES[page];
  // 01:放大衝入/橫甩/直甩輪流;02:硬切(從 1.03 倍縮回,不閃白、不震動)
  const enter = style === "plate" ? "deck-cut"
    : ["deck-zoom", dir > 0 ? "deck-whip-next" : "deck-whip-prev", "deck-whip-y"][page % 3];
  return (
    <DeckStyleCtx.Provider value={style}>
    <section ref={root} className={`deck-root deck-${style} relative isolate h-full overflow-hidden text-fg-primary`}
             style={{ ...deckVars(style), fontFamily: "var(--tk-font-sans)" } as CSSProperties}
             aria-roledescription={D.label}>
      <div aria-hidden key={`bg${style}${slide.sec}`}
           className={`deck-fade absolute inset-0 -z-10 ${style === "neon" ? "deck-bg-neon" : "deck-bg-plate"}`}
           style={{ ["--deck-glow" as string]: GLOW[slide.sec] }} />
      {demo && (
        <button type="button" onClick={() => setDemo(false)} aria-label={D.demoCover}
                className="deck-fade absolute inset-0 z-50 flex flex-col items-center justify-center bg-bg-base">
          <span className="deck-pop font-display font-bold text-gradient" style={{ fontSize: "8.4vw", lineHeight: 1.1 }}>{D.demoCover}</span>
          {/* 稍微朝右下的箭頭:請觀眾改看監控畫面 */}
          <span aria-hidden className="deck-nudge-dr mt-[4vh] self-end pr-[14vw] text-accent">
            <svg viewBox="0 0 120 80" style={{ width: "12.2vw" }} fill="none" stroke="currentColor" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round">
              <g transform="rotate(22 60 40)"><path d="M8 40 H106" /><path d="M76 12 L108 40 L76 68" /></g>
            </svg>
          </span>
        </button>
      )}
      <div className="absolute flex flex-col gap-4 p-8"
           style={{ width: DESIGN_W, height: DESIGN_H, left: fit.x, top: fit.y,
                    transform: `scale(${fit.s})`, transformOrigin: "0 0" }}>
        <div className="flex items-center gap-4">
          <span key={`s${slide.sec}`} className={`deck-pop rounded-full border border-line px-3 py-0.5 text-base text-fg-muted ${style === "plate" ? "font-mono uppercase tracking-widest" : ""}`}>
            {D.sections[slide.sec]}
          </span>
          <button type="button" onClick={flip} title={D.style.hint}
                  className="rounded-full border border-accent/60 px-3 py-0.5 text-base text-accent hover:bg-accent/10">
            {D.style[style]} ⇄
          </button>
          <span className="ml-auto font-mono text-base text-fg-faint">{page + 1} / {SLIDES.length}</span>
        </div>
        <div key={`${page}-${style}`} className={`flex min-h-0 flex-1 flex-col gap-4 ${enter}`}>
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
      </div>
    </section>
    </DeckStyleCtx.Provider>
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
function loadStyle(): string | null {
  try { return localStorage.getItem(STYLE_KEY); } catch { return null; }
}
/** 「研究成果與獲獎」三張卡片的標誌(官網下載後打包,不連外網),順序同 D.awards.items */
const AWARD_LOGO = [logoNstc, logoCisc, logoEpj];

/** 01 霓虹圖示風:光暈跟著段落換色 */
const GLOW: Record<Sec, string> = {
  cover: "var(--tk-accent-2)", bg: "var(--tk-state-danger)", qkd: "var(--tk-accent-2)", evo: "var(--tk-accent)",
  method: "var(--tk-state-ok)",
  demo: "var(--tk-actor-eve)",
  protoA: "var(--tk-actor-alice)",
  protoB: "var(--tk-actor-bob)",
  sum: "var(--tk-accent)",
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

// ---------------------------------------------------------------- 每一頁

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
    sec: "bg", title: D.rise.title,
    body: (
      <div className="flex h-full flex-col justify-center gap-8">
        <div className="flex items-stretch gap-4">
          <In i={1} className="flex-1"><Card className="h-full">
            <div className="font-display text-2xl font-bold">{D.rise.old.name}</div>
            <div className="mt-2 text-xl">{D.rise.old.how}</div>
            <div className="deck-alarm mt-3 text-lg font-bold text-state-danger" style={delay(3)}>－ {D.rise.old.bad}</div>
          </Card></In>
          <div className="flex w-56 items-center"><Arrow i={4} label={D.rise.arrow} /></div>
          <In i={5} className="flex-1"><Card className="h-full border-accent/60 shadow-glow">
            <div className="font-display text-2xl font-bold text-gradient">{D.rise.qkd.name}</div>
            <div className="mt-2 text-xl">{D.rise.qkd.how}</div>
            <div className="mt-3 text-lg text-state-ok">＋ {D.rise.qkd.good}</div>
            <div className="mt-1 text-lg text-fg-muted">{D.rise.qkd.when}</div>
          </Card></In>
        </div>
        <div className="deck-pop origin-left text-2xl font-bold text-gradient" style={delay(8)}>{D.rise.end}</div>
      </div>
    ),
  },
  {
    sec: "qkd", title: D.intro.title,
    body: (
      <div className="flex h-full flex-col gap-4">
        <Channel eve left={<Node who="alice" size="md" />} right={<Node who="bob" size="md" />} />
        <In i={1} className="text-base text-fg-muted">{D.intro.eve}</In>
        <div className="grid grid-cols-3 gap-5">
          {D.intro.steps.map((st, k) => (
            <In key={st.t} i={k * 2 + 2}><Card className="h-full">
              <div className="font-mono text-lg text-accent-2">{k + 1}</div>
              <div className="font-display text-2xl font-bold">{st.t}</div>
              <div className="mt-2 text-lg text-fg-muted">{st.d}</div>
            </Card></In>
          ))}
        </div>
        <div className="deck-alarm text-2xl font-bold text-state-ok" style={delay(9)}>{D.intro.catch}</div>
        <In i={11} className="text-xl font-bold text-state-warn">{D.intro.cost}</In>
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
    sec: "evo", title: D.cost.title,
    body: (
      <div className="flex h-full flex-col gap-2">
        <div className="deck-in grid grid-cols-[36rem_19rem_1fr_9rem] gap-4 border-b border-line pb-2 text-base text-fg-muted" style={delay(1)}>
          {D.cost.cols.map((c) => <span key={c}>{c}</span>)}
        </div>
        {D.cost.rows.map((r, k) => (
          <In key={r.name} i={k + 2} className="grid grid-cols-[36rem_19rem_1fr_9rem] items-center gap-4">
            <div className="flex flex-col"><span className="whitespace-nowrap text-xl font-bold leading-tight">{r.name}<sup className="ml-1 font-mono text-sm text-fg-faint">[{r.ref}]</sup></span>
              <span className="text-sm text-fg-muted">{r.kind}</span></div>
            <span className="font-mono text-lg font-bold text-accent">{r.price}</span>
            <span className="font-display text-2xl font-bold text-state-danger">
              {r.lo !== r.hi && <><CountUp to={r.lo} delay={(k + 2) * STAGGER} />–</>}<CountUp to={r.hi} delay={(k + 2) * STAGGER} /> {D.cost.unit}
            </span>
            <span className="font-mono text-base text-fg-muted">{r.year}</span>
          </In>
        ))}
        <div className="flex items-stretch gap-5 pt-1">
          <div className="deck-alarm flex-1" style={delay(9)}>
            <Card className="h-full border-state-warn/60 !p-3 shadow-glow">
              <div className="text-lg font-bold text-state-warn">{D.cost.yearHead}</div>
              <div className="text-lg">{D.cost.yearBody}
                <span className="ml-3 font-display text-xl font-bold text-state-warn">{D.cost.yearTwd} <CountUp to={131} delay={9 * STAGGER} dur={1400} /> {D.cost.unit}</span>
              </div>
              <div className="mt-1 text-sm text-fg-muted">{D.cost.yearNote}</div>
            </Card>
          </div>
          <div className="deck-alarm flex flex-1 items-center whitespace-pre-line text-xl font-bold text-state-danger" style={delay(11)}>{D.cost.end}</div>
        </div>
        <In i={12} className="text-sm text-fg-faint">{D.cost.fx}</In>
        <In i={12}><Src>{D.cost.src}</Src></In>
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
            <div className="grid grid-cols-2 gap-2">{D.sqkd.caps.map((c, k) => <LitChip key={c} i={k + 2}>{c}</LitChip>)}</div></div>} />
        <div className="grid min-h-0 flex-1 grid-cols-2 items-center gap-8">
          {D.sqkd.vs.map((x, k) => (
            <In key={x.name} i={k * 5 + 6}><Card className={k === 1 ? "border-state-ok/60 shadow-glow" : "border-state-danger/50"}>
              <div className={`font-display text-3xl font-bold ${k === 1 ? "text-state-ok" : "text-state-danger"}`}>{x.name}</div>
              <ul className="mt-3 flex flex-col gap-2 text-2xl">
                <li>{x.pre}<span className={`font-bold ${k === 1 ? "text-state-ok" : "text-state-danger"}`}>{x.key}</span>
                  {x.sub && <div className="text-xl text-fg-muted">{x.sub}</div>}</li>
                {x.points.map((t) => <li key={t}>{t}</li>)}
              </ul>
            </Card></In>
          ))}
        </div>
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
      </div>
    ),
  },
  {
    sec: "method", title: D.setup.title,
    body: (
      <div className="flex h-full flex-col justify-center gap-10">
        <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-stretch gap-4">
          {D.setup.steps.map((x, k) => (
            <Fragment key={x.t}>
              {k > 0 && <In i={k * 3} className="flex items-center text-4xl text-accent">→</In>}
              <In i={k * 3 + 1}><Card className={`h-full ${k === 2 ? "border-state-ok/60 shadow-glow" : "border-accent/60"}`}>
                <div className="font-mono text-base text-fg-muted">{x.n}</div>
                <div className={`font-display text-3xl font-bold ${k === 2 ? "text-state-ok" : "text-accent"}`}>{x.t}</div>
                <div className="mt-2 text-xl">{x.d}</div>
              </Card></In>
            </Fragment>
          ))}
        </div>
        <div className="deck-alarm text-center font-display text-4xl font-bold text-state-ok" style={delay(9)}>
          {D.setup.runsHead} <CountUp to={100000} delay={9 * STAGGER} dur={1400} /> {D.setup.runsUnit}
        </div>
        <In i={11} className="text-center text-xl text-fg-muted">{D.setup.demo}</In>
      </div>
    ),
  },
  ...SLIDES_A.map((x) => ({ sec: "protoA" as const, ...x })),
  { sec: "demo", title: D.demoA.title, body: <DemoCue lead={D.demoA.lead} /> },
  ...SLIDES_B.map((x) => ({ sec: "protoB" as const, ...x })),
  { sec: "demo", title: D.demoB.title, body: <DemoCue lead={D.demoB.lead} /> },
  { sec: "sum", title: S.pages.sum.title, body: <Summary /> },
  {
    sec: "sum", title: D.awards.title,
    body: (
      <div className="flex h-full flex-col justify-center gap-5">
        {D.awards.items.map((x, k) => (
          <In key={x.t} i={k * 2 + 1}><Card className={`flex items-center gap-6 ${x.pending ? "border-accent/60" : "border-state-ok/60"}`}>
            <span className={`w-48 shrink-0 whitespace-nowrap text-center font-display text-3xl font-bold ${x.pending ? "text-accent" : "text-state-ok"}`}>{x.tag}</span>
            <span className="flex h-24 w-64 shrink-0 items-center justify-center rounded-lg bg-white p-3">
              <img src={AWARD_LOGO[k]} alt="" className="max-h-full max-w-full object-contain" />
            </span>
            <div>
              <div className="text-3xl font-bold">{x.t}</div>
              <div className="mt-1 text-xl text-fg-muted">{x.d}</div>
            </div>
          </Card></In>
        ))}
      </div>
    ),
  },
];

/** 換到監控畫面 Demo 的提示頁 */
function DemoCue({ lead }: { lead: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4">
      <div className="deck-pop text-center text-4xl font-bold text-actor-eve" style={delay(2)}>
        {lead} <span className="deck-nudge">→</span>
      </div>
    </div>
  );
}
