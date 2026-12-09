/**
 * 開場簡報(IntroDeck)用的動畫積木。只動 transform / opacity;減少動態時 CSS 直接停掉動畫、
 * 數字直接顯示終值(UI 規則 §4 的開場簡報例外)。
 */
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useReducedMotion } from "../ui/motion";
import { S } from "../ui/strings";
import type { DeckStyle } from "../ui/tokens";

/** 目前的簡報風格:01 霓虹圖示風(neon)/ 02 論文圖版風(plate) */
export const DeckStyleCtx = createContext<DeckStyle>("neon");
export const useDeckStyle = () => useContext(DeckStyleCtx);

/** 同一頁裡各區塊依序進場的間隔(ms) */
export const STAGGER = 160;

// ---------------------------------------------------------------- 數字跳動

/** 進頁後 delay ms 開始,在 dur ms 內從 0 數到 to(ease-out) */
export function CountUp({ to, delay = 0, dur = 1200, decimals = 0 }: {
  to: number; delay?: number; dur?: number; decimals?: number;
}) {
  const reduced = useReducedMotion();
  const [v, setV] = useState(reduced ? to : 0);
  useEffect(() => {
    if (reduced) { setV(to); return; }
    let raf = 0;
    const t0 = performance.now() + delay;
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - t0) / dur));
      setV(to * (1 - (1 - p) ** 3));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, delay, dur, reduced]);
  return <span className="font-mono tabular-nums">{v.toFixed(decimals)}</span>;
}

// ---------------------------------------------------------------- 標題逐字浮現

export function DeckTitle({ text }: { text: string }) {
  const style = useDeckStyle();
  if (style === "neon") return <TitleChars text={text} />;
  const n = [...text].length;
  const typed = n * 32;
  return (
    <span className="flex flex-col gap-3">
      <span aria-label={text}>
        {[...text].map((c, k) => (
          <span key={k} aria-hidden className="deck-type whitespace-pre" style={{ animationDelay: `${k * 32}ms` }}>{c}</span>
        ))}
      </span>
      {/* 主角光點:沿著標題下的細線把線寫出來,停在線尾 */}
      <span aria-hidden className="relative block h-px w-full">
        <span className="deck-rule absolute inset-0 bg-fg-primary" style={{ animationDelay: `${typed}ms` }} />
        <span className="deck-spark absolute inset-0" style={{ animationDelay: `${typed}ms` }}>
          <span className="absolute left-0 top-1/2 h-0.5 w-24 -translate-x-full -translate-y-1/2 bg-gradient-to-r from-transparent to-accent" />
          <span className="absolute left-0 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent shadow-glow" />
        </span>
      </span>
    </span>
  );
}

export function TitleChars({ text }: { text: string }) {
  return (
    <span aria-label={text}>
      {[...text].map((c, k) => (
        <span key={k} aria-hidden className="deck-char inline-block whitespace-pre" style={{ animationDelay: `${k * 28}ms` }}>{c}</span>
      ))}
    </span>
  );
}

// ---------------------------------------------------------------- 角色與通道

const ACTOR_BG = { alice: "bg-actor-alice", bob: "bg-actor-bob" } as const;
const ACTOR_TEXT = { alice: "text-actor-alice", bob: "text-actor-bob" } as const;

export function Node({ who, role, size = "lg" }: { who: "alice" | "bob"; role?: string; size?: "md" | "lg" }) {
  const dim = size === "lg" ? "h-16 w-16 text-2xl" : "h-12 w-12 text-xl";
  return (
    <div className="flex flex-col items-center gap-1">
      <span className={`deck-pop inline-flex ${dim} items-center justify-center rounded-full font-display font-bold text-bg-base shadow-glow ${ACTOR_BG[who]}`}>
        {S.role[who][0]}
      </span>
      <span className={`text-lg font-bold ${ACTOR_TEXT[who]}`}>{S.role[who]}</span>
      {role && <span className="text-base text-fg-muted">{role}</span>}
    </div>
  );
}

/**
 * Alice ──光子──▶ Bob。光子沿通道一直飛(代表一直在送粒子);
 * thread = 糾纏線(紫色虛線流動);eve = 中間有 Eve 攔截,光子到她那裡變紅色重送。
 */
export function Channel({ left, right, thread = false, eve = false, photons = 3 }: {
  left: ReactNode; right: ReactNode; thread?: boolean; eve?: boolean; photons?: number;
}) {
  return (
    // 有 Eve 時她的圖示與名字掛在通道下方,底下多留空間,下一行字才不會被蓋到
    <div className={`grid grid-cols-[auto_1fr_auto] items-center gap-4 ${eve ? "mb-14" : ""}`}>
      {left}
      <div className="relative h-16">
        <div className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-line" />
        {thread && (
          // 糾纏線:虛線條往右流(代表「還連著」),用 translateX 移動一個週期
          <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-[18px] overflow-hidden rounded-full" aria-hidden>
            <div className="deck-thread h-full w-[calc(100%+22px)] -translate-x-[22px]"
                 style={{ backgroundImage: "repeating-linear-gradient(90deg, var(--tk-accent-2) 0 14px, transparent 14px 22px)" }} />
          </div>
        )}
        <div className="absolute inset-0 overflow-hidden">
          {eve ? (
            <>
              <div className="deck-fly-a absolute inset-y-0 left-0 w-full"><Photon /></div>
              <div className="deck-fly-b absolute inset-y-0 left-0 w-full"><Photon bad /></div>
            </>
          ) : Array.from({ length: photons }, (_, k) => (
            <div key={k} className="deck-fly absolute inset-y-0 left-0 w-full" style={{ animationDelay: `${-k * (2400 / photons)}ms` }}>
              <Photon />
            </div>
          ))}
        </div>
        {eve && (
          <div className="absolute left-1/2 top-full -translate-x-1/2 -translate-y-3">
            <div className="deck-eve flex flex-col items-center">
              <span className="inline-flex h-9 w-9 rotate-45 items-center justify-center rounded-sm bg-actor-eve">
                <span className="-rotate-45 font-bold text-bg-base">E</span>
              </span>
              <span className="mt-1 text-base font-bold text-actor-eve">{S.role.eve}</span>
            </div>
          </div>
        )}
      </div>
      {right}
    </div>
  );
}

function Photon({ bad = false }: { bad?: boolean }) {
  return (
    <span className={`absolute top-1/2 left-0 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full ${
      bad ? "bg-state-danger" : "bg-accent-2"} shadow-glow`} />
  );
}

// ---------------------------------------------------------------- 能力標籤

/** 依序點亮的能力標籤 */
export function LitChip({ i, children, tone = "on" }: { i: number; children: ReactNode; tone?: "on" | "add" }) {
  return (
    <span className={`deck-light rounded-full border px-3 py-1 text-lg ${tone === "add" ? "border-state-ok/70 bg-state-ok/15" : "border-accent/60 bg-accent/10"}`}
          style={{ animationDelay: `${i * STAGGER}ms` }}>
      {children}
    </span>
  );
}

/** 先亮起來,到 dropAt 被一條紅線劃掉、變暗 */
export function DropChip({ i, dropAt, children }: { i: number; dropAt: number; children: ReactNode }) {
  return (
    <span className="deck-light relative rounded-full border border-accent/60 bg-accent/10 px-3 py-1 text-lg"
          style={{ animationDelay: `${i * STAGGER}ms` }}>
      <span className="deck-dim inline-block" style={{ animationDelay: `${dropAt * STAGGER}ms` }}>{children}</span>
      <span className="deck-strike absolute inset-x-2 top-1/2 h-0.5 bg-state-danger" style={{ animationDelay: `${dropAt * STAGGER}ms` }} />
    </span>
  );
}

// ---------------------------------------------------------------- 加密頁:鎖被敲開

export function CrackLock({ at }: { at: number }) {
  const d = `${at * STAGGER}ms`;
  return (
    <svg viewBox="0 0 80 90" className="h-24 w-24 overflow-visible" aria-hidden>
      <g>
        <path d="M22 40 V26 a18 18 0 0 1 36 0 V40" fill="none" strokeWidth={7} strokeLinecap="round"
              className="deck-crack-up stroke-fg-muted" style={{ animationDelay: d, transformBox: "fill-box", transformOrigin: "left bottom" }} />
        <rect x={10} y={40} width={30} height={42} rx={6} className="deck-crack-l fill-state-warn"
              style={{ animationDelay: d, transformBox: "fill-box", transformOrigin: "right bottom" }} />
        <rect x={40} y={40} width={30} height={42} rx={6} className="deck-crack-r fill-state-warn"
              style={{ animationDelay: d, transformBox: "fill-box", transformOrigin: "left bottom" }} />
        <circle cx={40} cy={58} r={5} className="fill-bg-base" />
      </g>
    </svg>
  );
}

// ---------------------------------------------------------------- 新聞頁:信封被截收,日後被解開

export function Envelope() {
  return (
    <svg viewBox="0 0 40 28" className="h-8 w-11" aria-hidden>
      <rect x={1} y={1} width={38} height={26} rx={3} className="fill-bg-raised stroke-accent" strokeWidth={2} />
      <path d="M2 3 L20 16 L38 3" fill="none" className="stroke-accent" strokeWidth={2} />
    </svg>
  );
}

/** 一次性:從左飛到右 */
export function TravelOnce({ i, children }: { i: number; children: ReactNode }) {
  return (
    <div className="relative h-10 flex-1 overflow-hidden">
      <div className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-line" />
      <div className="deck-travel absolute inset-y-0 left-0 w-full" style={{ animationDelay: `${i * STAGGER}ms` }}>
        <span className="absolute top-1/2 left-0 -translate-y-1/2">{children}</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- 流程圖:光子一步一步走

const STEP_MS = 1700;

/**
 * steps 依序出現後,一顆光點從第 1 步跳到最後一步,走到哪步哪步發光;走完停一下再從頭。
 * 光點位置量測各步驟方塊左緣中點,只用 transform 移動。
 */
export function useFlowWalker(n: number, startDelay: number) {
  const reduced = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const steps = useRef<(HTMLDivElement | null)[]>([]);
  const [pts, setPts] = useState<{ x: number; y: number }[]>([]);
  const [at, setAt] = useState(-1);
  const remeasure = useRef<() => void>(() => {});

  useLayoutEffect(() => {
    // 用 offset(相對於 box,box 是 relative)量,不受進場動畫的 transform 影響
    const measure = () => {
      setPts(steps.current.slice(0, n).map((el) => {
        if (!el) return { x: 0, y: 0 };
        let x = 0, y = 0, cur: HTMLElement | null = el;
        while (cur && cur !== box.current) { x += cur.offsetLeft; y += cur.offsetTop; cur = cur.offsetParent as HTMLElement | null; }
        return { x, y: y + el.offsetHeight / 2 };
      }));
    };
    remeasure.current = measure;
    measure();
    const ro = new ResizeObserver(measure);
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, [n]);

  useEffect(() => {
    if (reduced) return;
    let k = -1;
    let id = 0;
    // 0 … n−1 逐步走,第 n 拍熄掉停一下,再從頭
    const run = () => { remeasure.current(); k = k + 1 > n ? 0 : k + 1; setAt(k < n ? k : -1); };
    const t0 = window.setTimeout(() => { run(); id = window.setInterval(run, STEP_MS); }, startDelay);
    return () => { window.clearTimeout(t0); window.clearInterval(id); };
  }, [n, startDelay, reduced]);

  const dot = at >= 0 && pts[at] ? (
    <span aria-hidden className="pointer-events-none absolute left-0 top-0 z-10 h-5 w-5 rounded-full bg-accent-2 shadow-glow"
          style={{ transform: `translate(${pts[at].x - 10}px, ${pts[at].y - 10}px)`,
                   transition: "transform var(--tk-motion-story) var(--tk-ease-travel)" }}>
      <span className="deck-ping absolute inset-0 rounded-full bg-accent-2" />
    </span>
  ) : null;
  return { box, steps, at, dot };
}

// ---------------------------------------------------------------- 曲線上跑的點

/** polyline 上跑一次的點(SVG animateMotion),停在終點;減少動態時直接放在終點 */
export function RunnerDot({ path, end, delayMs, cls }: { path: string; end: { x: number; y: number }; delayMs: number; cls: string }) {
  const reduced = useReducedMotion();
  if (reduced) return <circle cx={end.x} cy={end.y} r={7} className={cls} />;
  return (
    <circle r={7} className={cls} opacity={0}>
      <set attributeName="opacity" to="1" begin={`${delayMs}ms`} fill="freeze" />
      <animateMotion path={path} dur="1.6s" begin={`${delayMs}ms`} fill="freeze" calcMode="linear" />
    </circle>
  );
}
