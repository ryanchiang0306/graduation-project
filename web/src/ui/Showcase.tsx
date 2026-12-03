import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useReducedMotion } from "./motion";
import { RuleSheet, stepFocus } from "./RuleSheet";
import { fmt, S } from "./strings";
import { ease, tokenVar } from "./tokens";

/**
 * 待機展示:點 Party 畫面左上角的 A / B 播放的全螢幕循環動畫,照協定 A 的步驟一步一步演。
 *
 * 做法借自 HyperFrames 的「可拖曳時間軸」:畫面上每個東西都是時間 t 的純函數
 * (沒有 CSS transition、沒有累積狀態),所以可以暫停、拖曳、倒轉、跳步驟,循環接縫也是無縫的。
 * 純教學示意,不讀任何執行中的資料。示範的數字(KEY 鏈、s = 0、b = 10、a = 01)
 * 都是協定實際會出現的一組結果(I⊗H / H⊗I 作用在 |C⟩ 上,R₀(0,1) = (1,0))。
 */

// ---- 步驟時間表 --------------------------------------------------------------
/** 開場 + 步驟 1–10 各自的長度(ms) */
const LENS = [4_500, 7_000, 6_500, 6_500, 7_500, 6_500, 7_000, 8_000, 7_000, 6_500, 7_500];
const START = LENS.map((_, i) => LENS.slice(0, i).reduce((a, b) => a + b, 0));
const L = START[LENS.length - 1] + LENS[LENS.length - 1];
/** 第 i 步開始後 ms 毫秒的絕對時間 */
const at = (i: number, ms = 0) => START[i] + ms;
/** Bob 測量(塌縮)的瞬間;減少動態時停在這一格之後 */
const COLLAPSE = at(4, 4_400);
/** Alice 測量的瞬間 */
const ALICE_M = at(7, 2_600);
const W = 1600, H = 900;
/** 動畫更新間隔上限(60 fps) */
const FRAME_MS = 1000 / 60;

type P = { x: number; y: number };
type Viewer = "alice" | "bob";

// ---- 時間工具 ----------------------------------------------------------------
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** t 在 [a, b] 之間的進度 0–1 */
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const lerpP = (a: P, b: P, p: number): P => ({ x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p) });
/** 第 i 步裡 [from, to] 這段的可見度:淡入、淡出各 400ms */
const vis = (t: number, i: number, from = 0, to = LENS[i]) =>
  seg(t, at(i, from), at(i, from + 400)) * (1 - seg(t, at(i, to - 400), at(i, to)));
/** 二次貝茲弧線,bend = 控制點相對中點的垂直位移 */
function arc(a: P, b: P, u: number, bend: number): P {
  const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + bend };
  const v = 1 - u;
  return { x: v * v * a.x + 2 * u * v * c.x + u * u * b.x, y: v * v * a.y + 2 * u * v * c.y + u * u * b.y };
}
/** 把 tokens 的 cubic-bezier 字串變成函數,曲線跟其他動畫同一個來源 */
function bezier(css: string): (x: number) => number {
  const [x1, y1, x2, y2] = (css.match(/-?[\d.]+/g) ?? []).map(Number);
  const bx = (u: number) => 3 * x1 * u * (1 - u) ** 2 + 3 * x2 * u * u * (1 - u) + u ** 3;
  const by = (u: number) => 3 * y1 * u * (1 - u) ** 2 + 3 * y2 * u * u * (1 - u) + u ** 3;
  const dx = (u: number) => 3 * x1 * (1 - u) ** 2 + 6 * (x2 - x1) * u * (1 - u) + 3 * (1 - x2) * u * u;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let u = x;
    for (let i = 0; i < 8; i++) {
      const d = dx(u);
      if (Math.abs(d) < 1e-6) break;
      u = clamp01(u - (bx(u) - x) / d);
    }
    return by(u);
  };
}
const eTravel = bezier(ease.travel), eSettle = bezier(ease.settle), eSnap = bezier(ease.snap);
/** 固定種子的整數雜湊:同一個 t 永遠畫出同一格 */
const rnd = (i: number, k: number) => {
  let h = (i * 374_761_393 + k * 668_265_263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1_274_126_177);
  return ((h ^ (h >>> 16)) >>> 0) / 4_294_967_296;
};
/** 以整個循環為週期的正弦:m 是整數,t = L 時回到原點(接縫無痕) */
const wave = (t: number, m: number, ph = 0) => Math.sin((2 * Math.PI * m * t) / L + ph);

// ---- 示範資料 ----------------------------------------------------------------
/** 12 輪 Bob 選的鏈;第 1 輪就是前面演的那一輪 */
const CHAINS = "KCKKCKCCKKCK";
const BLOCK = Array.from(CHAINS, (_, j) => (j === 0 ? "10" : `${rnd(j, 5) > 0.5 ? 1 : 0}${rnd(j, 6) > 0.5 ? 1 : 0}`));
const C_ROUNDS = [...CHAINS].flatMap((c, j) => (c === "C" ? [j] : []));
const K_ROUNDS = [...CHAINS].flatMap((c, j) => (c === "K" ? [j] : []));
/** Alice 抽查 ⌊7/2⌋ = 3 個 KEY 輪;剩下的串成原始金鑰 */
const SAMPLE = [K_ROUNDS[1], K_ROUNDS[4], K_ROUNDS[6]];
const RAW = K_ROUNDS.filter((j) => !SAMPLE.includes(j));
const RAW_BITS = RAW.flatMap((j) => [...BLOCK[j]]);
/** Eve 攪亂的 CHECK 輪 */
const BROKEN = [C_ROUNDS[1], C_ROUNDS[3]];
/** Bob 的四種可能結果(s = 0 時各 ¼),塌縮到 10 */
const BRANCH = ["00", "10", "11", "01"];
const HIT = 1;

// ---- 時鐘 --------------------------------------------------------------------
function useClock(open: boolean, reduced: boolean) {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const tRef = useRef(0);
  const base = useRef(0);
  useEffect(() => {
    if (!open) return;
    const t0 = reduced ? COLLAPSE + 800 : 0;
    tRef.current = t0; setT(t0); setPlaying(!reduced);
  }, [open, reduced]);
  useEffect(() => {
    if (!open || !playing) return;
    base.current = performance.now() - tRef.current;
    // 最多 60 fps:高刷新率螢幕(120–240 Hz)每秒會叫 rAF 上百次,畫面看不出差別但 CPU 多花好幾倍。
    // 60 Hz 螢幕(投影機)每幀間隔本來就是 ~16.7ms,不會被跳過;時間仍以實際 now 算,不會變慢。
    let last = -Infinity;
    let id = requestAnimationFrame(function frame(now) {
      id = requestAnimationFrame(frame);
      const gap = now - last;
      if (gap < FRAME_MS - 1) return;
      last = gap >= FRAME_MS && gap < FRAME_MS * 2 ? now - (gap % FRAME_MS) : now;
      const v = (now - base.current) % L;
      tRef.current = v; setT(v);
    });
    return () => cancelAnimationFrame(id);
  }, [open, playing]);
  const seek = (v: number) => {
    const x = ((v % L) + L) % L;
    tRef.current = x; setT(x); base.current = performance.now() - x;
  };
  return { t, playing, setPlaying, seek, toggle: () => setPlaying((p) => !p) };
}

const chapterOf = (t: number): number => START.reduce<number>((c, s, i) => (t >= s ? i : c), 0);
const clock = (ms: number) => {
  const m = Math.floor(ms / 60_000), s = Math.floor((ms % 60_000) / 1000), cs = Math.floor((ms % 1000) / 10);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
};

// ---- 元件 --------------------------------------------------------------------
export function Showcase({ open, viewer, onClose }: { open: boolean; viewer: Viewer; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const playBtn = useRef<HTMLButtonElement>(null);
  const reduced = useReducedMotion();
  const c = useClock(open, reduced);
  const wasPlaying = useRef(false);
  // 底部抽屜:拉出來時先暫停讓人看表,收起時回到原本的播放狀態
  const [sheet, setSheet] = useState(false);
  const playedBeforeSheet = useRef(false);
  const toggleSheet = () => {
    if (!sheet) { playedBeforeSheet.current = c.playing; c.setPlaying(false); }
    else if (playedBeforeSheet.current) c.setPlaying(true);
    setSheet(!sheet);
  };
  useEffect(() => { if (!open) setSheet(false); }, [open]);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    // showModal 會把焦點放到第一個按鈕(結束展示),改放到播放鍵:空白鍵 = 播放/暫停
    if (open && !d.open) { d.showModal(); playBtn.current?.focus(); }
    if (!open && d.open) d.close();
  }, [open]);

  const ch = chapterOf(c.t);
  const n = LENS.length - 1;
  const cap = ch === 0 ? S.show.introCap[viewer] : S.show.steps[ch - 1] ?? S.show.steps[0];
  const who = S.role[viewer];
  // 上一步:這一步已經演了一陣子就回到這一步開頭,否則回上一步
  const prev = () => c.seek(c.t - START[ch] > 1_500 ? START[ch] : START[(ch + n) % (n + 1)]);
  const next = () => c.seek(START[(ch + 1) % (n + 1)]);
  const onKey = (e: KeyboardEvent) => {
    // Esc:抽屜開著就先收抽屜,不要直接關掉整個展示(擋掉 keydown 預設動作,dialog 就不會 cancel)
    if (e.key === "Escape" && sheet) { e.preventDefault(); toggleSheet(); return; }
    const tag = (e.target as HTMLElement).tagName;
    if (e.key === "ArrowRight" && tag !== "INPUT") { e.preventDefault(); next(); return; }
    if (e.key === "ArrowLeft" && tag !== "INPUT") { e.preventDefault(); prev(); return; }
    if (tag === "BUTTON" || tag === "INPUT") return;   // 讓按鈕、滑桿自己處理空白鍵
    if (e.key === " ") { e.preventDefault(); c.toggle(); }
  };

  return (
    <dialog ref={ref} onClose={onClose} onKeyDown={onKey} aria-label={fmt(S.show.badge, { who })}
            className="m-0 h-dvh max-h-none w-dvw max-w-none border-0 bg-bg-base p-0 text-fg-primary backdrop:bg-bg-base">
      {open && (
        <div className="relative flex h-full flex-col gap-3 overflow-hidden p-6 pb-14">
          <div className="flex items-center gap-3">
            <span className="rounded-full border border-accent/50 bg-accent/10 px-3 py-0.5 font-mono text-sm text-accent">
              {fmt(S.show.badge, { who })}
            </span>
            <span className="text-sm text-fg-faint">{S.show.hint}</span>
            <button type="button" onClick={onClose}
                    className="ml-auto rounded-full border border-line px-4 py-1 text-fg-muted hover:text-fg-primary">
              ✕ {S.show.close}
            </button>
          </div>

          <svg viewBox={`0 0 ${W} ${H}`} className="min-h-0 w-full flex-1 cursor-pointer" onClick={c.toggle}
               role="img" aria-label={`${cap.say}。${cap.sub}`}>
            <Frame t={c.t} viewer={viewer} />
          </svg>

          <div className="flex min-h-28 items-start gap-6" aria-live="polite">
            <span className="w-24 shrink-0 font-mono text-3xl font-bold text-fg-faint">{String(ch).padStart(2, "0")}</span>
            <span key={`${viewer}-${ch}`} className="anim-pop flex max-w-5xl flex-col gap-1">
              <span className="font-mono text-sm text-accent">{ch === 0 ? S.show.intro : fmt(S.show.stepOf, { i: ch, n })}</span>
              <span className="font-display text-2xl font-bold">{cap.say}</span>
              <span className="text-lg leading-relaxed text-fg-muted">{cap.sub}</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button type="button" onClick={prev} className="rounded-full border border-line px-3 py-1.5 text-fg-muted hover:text-fg-primary">
              {S.show.prev}
            </button>
            <button type="button" ref={playBtn} onClick={c.toggle} className="btn-primary w-28 rounded-full px-4 py-1.5 font-bold">
              {c.playing ? S.show.pause : S.show.play}
            </button>
            <button type="button" onClick={next} className="rounded-full border border-line px-3 py-1.5 text-fg-muted hover:text-fg-primary">
              {S.show.next}
            </button>
            <span className="w-44 text-center font-mono text-sm text-fg-muted">{clock(c.t)} / {clock(L)}</span>
            <div className="relative flex-1">
              {/* 步驟刻度:點一下跳到那一步 */}
              <div className="pointer-events-none absolute inset-x-0 -top-5 h-4">
                {START.map((s, i) => (
                  <button key={s} type="button" onClick={() => c.seek(s)} aria-label={fmt(S.show.chapter, { i })}
                          className={`pointer-events-auto absolute -translate-x-1/2 font-mono text-sm ${i === ch ? "font-bold text-accent" : "text-fg-faint"}`}
                          style={{ left: `${(s / L) * 100}%` }}>{i}</button>
                ))}
              </div>
              <input type="range" min={0} max={L - 1} step={10} value={Math.round(c.t)} aria-label={S.show.scrub}
                     onPointerDown={() => { wasPlaying.current = c.playing; c.setPlaying(false); }}
                     onPointerUp={() => { if (wasPlaying.current) c.setPlaying(true); }}
                     onChange={(e) => c.seek(Number(e.target.value))}
                     className="w-full accent-accent" />
            </div>
          </div>
          <RuleSheet open={sheet} onToggle={toggleSheet} focus={stepFocus(ch)} />
        </div>
      )}
    </dialog>
  );
}

// ---- 場景配置 ----------------------------------------------------------------
const A: P = { x: 200, y: 430 }, B: P = { x: 1400, y: 430 }, C: P = { x: 800, y: 430 };
const QB: { side: Viewer; home: P; end: P }[] = [
  { side: "alice", home: { x: 700, y: 340 }, end: { x: 360, y: 370 } },
  { side: "alice", home: { x: 700, y: 520 }, end: { x: 360, y: 490 } },
  { side: "bob", home: { x: 900, y: 340 }, end: { x: 1240, y: 370 } },
  { side: "bob", home: { x: 900, y: 520 }, end: { x: 1240, y: 490 } },
];
const BONDS: [number, number][] = [[0, 2], [1, 3], [0, 1], [2, 3]];
/** 古典通道的高度 */
const CY = 730;
/** 輪次條 */
const BOX = 60, PITCH = 76;
const SX = 800 - (CHAINS.length * PITCH - (PITCH - BOX)) / 2, SY = 96;
const boxX = (j: number) => SX + j * PITCH;

/** 第 k 顆 qubit 在時間 t 的位置與出場縮放 */
function qpos(k: number, t: number): { p: P; s: number } {
  const q = QB[k];
  const born = at(1, 300 + k * 180);
  let p = arc(A, q.home, eTravel(seg(t, born, born + 900)), -140);
  if (q.side === "alice") p = lerpP(p, q.end, eSettle(seg(t, at(2, 400), at(2, 1_700))));
  else {
    const d = at(2, 600 + (k - 2) * 220);
    p = arc(p, q.end, eTravel(seg(t, d, d + 1_700)), k === 2 ? -230 : 230);
  }
  return { p, s: eSnap(seg(t, born, born + 500)) };
}

function Frame({ t, viewer }: { t: number; viewer: Viewer }) {
  const master = seg(t, 0, 600) * (1 - seg(t, L - 800, L));
  const me = viewer === "alice" ? A : B;
  const eveOn = t >= at(10, 1_100);
  /** 第 10 步(Eve)開始時,前面的 qubit 與結果先退場 */
  const stage = 1 - seg(t, at(10), at(10, 500));
  const s0out = 1 - seg(t, at(0, 3_800), at(1));
  const title = Array.from(S.show.title);

  return (
    <>
      <defs>
        <linearGradient id="sc-grad" x1="0" x2="1">
          <stop offset="0" style={{ stopColor: tokenVar("accent") }} />
          <stop offset="1" style={{ stopColor: tokenVar("accent-2") }} />
        </linearGradient>
      </defs>

      {/* 星點:週期剛好是一個循環,接縫看不出來 */}
      {Array.from({ length: 80 }, (_, i) => {
        const x = (rnd(i, 1) * W + (t * (3 + (i % 4)) * W) / L) % W;
        const y = rnd(i, 2) * H + wave(t, 7 + (i % 4), i) * 14;
        return <circle key={i} cx={x} cy={y} r={1 + rnd(i, 4) * 2} className="fill-fg-faint"
                       style={{ opacity: 0.12 + 0.3 * (0.5 + 0.5 * wave(t, 20 + (i % 7), i * 1.7)) }} />;
      })}

      <g style={{ opacity: master }}>
        {/* 量子通道 A — B;Eve 介入時變紅、抖動 */}
        <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} strokeWidth={eveOn ? 4 : 2}
              className={eveOn ? "stroke-state-danger" : "stroke-line"}
              style={{ opacity: seg(t, at(0, 3_900), at(1, 100)), transform: eveOn ? `translateY(${wave(t, 600) * 3}px)` : undefined }} />
        {/* 古典通道:第 6 步起 */}
        <g style={{ opacity: seg(t, at(6, 3_200), at(6, 3_700)) }}>
          <line x1={A.x} y1={CY} x2={B.x} y2={CY} strokeWidth={2} strokeDasharray="3 9" strokeLinecap="round" className="stroke-fg-faint" />
          <text x={C.x} y={CY + 40} textAnchor="middle" className="fill-fg-faint text-lg">{S.show.classical}</text>
        </g>

        {/* ── 開場:布洛赫球 + 標題 ── */}
        <g style={{ opacity: seg(t, 600, 1_400) * s0out }}><Bloch t={t} /></g>
        <g style={{ opacity: s0out }}>
          {title.map((ch, i) => {
            const p = seg(t, 300 + i * 80, 800 + i * 80);
            return (
              <text key={i} x={C.x + (i - (title.length - 1) / 2) * 64} y={150} textAnchor="middle" fill="url(#sc-grad)"
                    className="font-display text-3xl font-bold"
                    style={{ opacity: p, transform: `translateY(${(1 - eSnap(p)) * 40}px)` }}>{ch}</text>
            );
          })}
          <text x={C.x} y={210} textAnchor="middle" className="fill-fg-muted text-xl"
                style={{ opacity: seg(t, 1_000, 1_600) }}>{S.show.lead[viewer]}</text>
        </g>

        {/* ── qubit 與糾纏(步驟 1–9) ── */}
        <g style={{ opacity: stage }}>
          {BONDS.map(([a, b], i) => {
            const pa = qpos(a, t).p, pb = qpos(b, t).p;
            const d = eSettle(seg(t, at(1, 1_500 + i * 150), at(1, 2_100 + i * 150)));
            const end = lerpP(pa, pb, d);
            // Bob 測量之後糾纏用掉了:線斷開淡出
            const gone = 1 - seg(t, COLLAPSE, COLLAPSE + 800);
            return (
              <g key={i}>
                <Glow id={`sc-g-bond${i}`} {...span(pa, end)} />
                <line x1={pa.x} y1={pa.y} x2={end.x} y2={end.y} strokeWidth={3} strokeLinecap="round"
                      strokeDasharray="10 12" strokeDashoffset={-(t * 0.06) % 22} filter={`url(#sc-g-bond${i})`}
                      className="stroke-accent-2" style={{ opacity: (d > 0 ? 0.9 : 0) * gone }} />
              </g>
            );
          })}
          {QB.map((q, k) => {
            const { p, s } = qpos(k, t);
            if (s <= 0) return null;
            const flying = q.side === "bob" && t > at(2, 600) && t < at(2, 2_700);
            const measured = q.side === "bob" ? t >= COLLAPSE : t >= ALICE_M;
            return (
              <g key={k}>
                {flying && Array.from({ length: 8 }, (_, j) => {
                  const g = qpos(k, t - (j + 1) * 35).p;
                  return <circle key={j} cx={g.x} cy={g.y} r={26 - j * 2.5} className="fill-actor-bob" style={{ opacity: 0.28 - j * 0.03 }} />;
                })}
                <Qubit p={p} s={s} side={q.side} measured={measured} t={t} k={k} />
                <text x={p.x} y={p.y + 56} textAnchor="middle" className="fill-fg-muted font-mono text-lg"
                      style={{ opacity: vis(t, 1, 1_000) + vis(t, 2, 0, 2_000) }}>{S.show.qubits[k]}</text>
              </g>
            );
          })}
          {/* 兩邊得到的位元 */}
          <BitTag x={1240} t={t} from={COLLAPSE + 200} side="bob" text={BRANCH[HIT]} />
          <BitTag x={360} t={t} from={at(7, 4_800)} side="alice" text={BRANCH[HIT]} />
        </g>

        {/* H 閘落在 qubit 上:Bob 在 qB1(步驟 4)、Alice 在 qA2(步驟 7) */}
        <GateDrop t={t} from={at(4, 1_200)} src={{ x: 680, y: 160 }} dst={{ x: 1240, y: 370 }} cls="fill-actor-bob" />
        <GateDrop t={t} from={at(7, 1_300)} src={{ x: 760, y: 150 }} dst={{ x: 360, y: 490 }} cls="fill-actor-alice" />

        <Step1 t={t} />
        <Step2 t={t} />
        <Chains t={t} />
        <Step4 t={t} />
        <Step5 t={t} />
        <Strip t={t} />
        <Step6 t={t} />
        <Step7 t={t} />
        <Step8 t={t} />
        <Step9 t={t} />
        <Step10 t={t} />

        {/* 節點 A / B:自己那一方有脈衝光環 */}
        {(["alice", "bob"] as const).map((side) => {
          const p = side === "alice" ? A : B;
          const mine = side === viewer;
          const s = mine ? eSnap(seg(t, 150, 900)) : eSnap(seg(t, 3_900, 4_500));
          return (
            <g key={side} style={{ transform: `scale(${s})`, transformOrigin: `${p.x}px ${p.y}px` }}>
              {mine && [0, 1, 2].map((k) => {
                const ph = (((t / 1_200) + k / 3) % 1 + 1) % 1;
                return <circle key={k} cx={p.x} cy={p.y} r={56 + ph * 70} fill="none" strokeWidth={2}
                               className={side === "alice" ? "stroke-actor-alice" : "stroke-actor-bob"} style={{ opacity: (1 - ph) * 0.55 }} />;
              })}
              {mine && <Glow id={`sc-g-${side}`} {...around(p, 54)} />}
              <circle cx={p.x} cy={p.y} r={54} filter={mine ? `url(#sc-g-${side})` : undefined}
                      className={side === "alice" ? "fill-actor-alice" : "fill-actor-bob"} />
              <text x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" className="fill-bg-base font-display text-3xl font-bold">
                {S.role[side][0]}
              </text>
              <text x={p.x} y={p.y + 88} textAnchor="middle" className="fill-fg-muted text-xl">{S.role[side]}</text>
            </g>
          );
        })}
        <text x={me.x} y={me.y - 82} textAnchor="middle" className="fill-accent text-lg font-bold"
              style={{ opacity: seg(t, 900, 1_500) }}>{S.show.me}</text>

        {/* 塌縮閃光 */}
        <rect x={0} y={0} width={W} height={H} className="fill-fg-primary" pointerEvents="none"
              style={{ opacity: t >= COLLAPSE ? 0.14 * (1 - seg(t, COLLAPSE, COLLAPSE + 500)) : 0 }} />
      </g>
    </>
  );
}

// ---- 共用小元件 --------------------------------------------------------------
/**
 * 光暈濾鏡(模糊 + 疊回原圖)。範圍只包住物件外擴 GLOW_PAD,不用整張畫布:
 * 每個光暈每幀都要重新模糊它的範圍,整張畫布 × 十幾個物件是最大的繪圖負擔。
 * 用 userSpaceOnUse 而不是預設的外框百分比:水平/垂直線的外框高或寬是 0,百分比範圍會整條消失。
 * stdDeviation 7 的 3σ ≈ 21px,再加線寬一半,GLOW_PAD = 32 之外看不出差別。
 */
const GLOW_PAD = 32;
function Glow({ id, x, y, w, h }: { id: string; x: number; y: number; w: number; h: number }) {
  return (
    <filter id={id} filterUnits="userSpaceOnUse" x={x - GLOW_PAD} y={y - GLOW_PAD} width={w + 2 * GLOW_PAD} height={h + 2 * GLOW_PAD}>
      <feGaussianBlur stdDeviation="7" result="b" />
      <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
    </filter>
  );
}
/** 圓心 p、半徑 r 的外框 */
const around = (p: P, r: number) => ({ x: p.x - r, y: p.y - r, w: 2 * r, h: 2 * r });
/** 線段 a–b 的外框 */
const span = (a: P, b: P) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) });

function Panel({ x, y, w, h, op, cls = "stroke-line", children }: {
  x: number; y: number; w: number; h: number; op: number; cls?: string; children: ReactNode;
}) {
  if (op <= 0) return null;
  return (
    <g style={{ opacity: op, transform: `translateY(${(1 - op) * -16}px)` }}>
      <rect x={x} y={y} width={w} height={h} rx={20} strokeWidth={2} className={`fill-bg-panel ${cls}`} />
      {children}
    </g>
  );
}

function Bloch({ t }: { t: number }) {
  const cx = 800, cy = 520, R = 150;
  const point = (tt: number) => {
    const pol = 0.95 + 0.55 * wave(tt, 13), az = (2 * Math.PI * 30 * tt) / L;
    const X = Math.sin(pol) * Math.cos(az), Y = Math.sin(pol) * Math.sin(az), Z = Math.cos(pol);
    return { x: cx + R * X, y: cy - R * Z * 0.96 + R * Y * 0.28 };
  };
  const tip = point(t);
  return (
    <g>
      <circle cx={cx} cy={cy} r={R} fill="none" strokeWidth={2} className="stroke-accent" style={{ opacity: 0.6 }} />
      <ellipse cx={cx} cy={cy} rx={R} ry={R * 0.28} fill="none" strokeWidth={1.5} className="stroke-accent" style={{ opacity: 0.35 }} />
      {[0, 1, 2].map((k) => {
        const a = (2 * Math.PI * 18 * t) / L + (k * Math.PI) / 3;
        return <ellipse key={k} cx={cx} cy={cy} rx={Math.abs(Math.cos(a)) * R} ry={R} fill="none" strokeWidth={1.2}
                        className="stroke-accent-2" style={{ opacity: 0.35 }} />;
      })}
      <line x1={cx} y1={cy - R - 12} x2={cx} y2={cy + R + 12} strokeDasharray="4 6" className="stroke-fg-faint" />
      <text x={cx} y={cy - R - 22} textAnchor="middle" className="fill-fg-muted font-mono text-xl">|0⟩</text>
      <text x={cx} y={cy + R + 44} textAnchor="middle" className="fill-fg-muted font-mono text-xl">|1⟩</text>
      {Array.from({ length: 16 }, (_, j) => {
        const g = point(t - (j + 1) * 45);
        return <circle key={j} cx={g.x} cy={g.y} r={7 - j * 0.35} className="fill-accent-2" style={{ opacity: 0.5 - j * 0.03 }} />;
      })}
      <Glow id="sc-g-arrow" {...span({ x: cx, y: cy }, tip)} />
      <Glow id="sc-g-tip" {...around(tip, 10)} />
      <line x1={cx} y1={cy} x2={tip.x} y2={tip.y} strokeWidth={4} strokeLinecap="round" className="stroke-accent" filter="url(#sc-g-arrow)" />
      <circle cx={tip.x} cy={tip.y} r={10} className="fill-accent" filter="url(#sc-g-tip)" />
    </g>
  );
}

function Qubit({ p, s, side, measured, t, k }: { p: P; s: number; side: Viewer; measured: boolean; t: number; k: number }) {
  const stroke = side === "alice" ? "stroke-actor-alice" : "stroke-actor-bob";
  const fill = side === "alice" ? "fill-actor-alice" : "fill-actor-bob";
  const a = (2 * Math.PI * 40 * t) / L + k;
  return (
    <g style={{ transform: `scale(${s})`, transformOrigin: `${p.x}px ${p.y}px` }}>
      <Glow id={`sc-g-q${k}`} {...around(p, 32)} />
      <circle cx={p.x} cy={p.y} r={30} strokeWidth={3} className={`${stroke} ${measured ? fill : "fill-bg-base"}`} filter={`url(#sc-g-q${k})`} />
      {/* 疊加態:兩顆反向繞行的小點;測量後消失 */}
      {!measured && [0, Math.PI].map((o) => (
        <circle key={o} cx={p.x + Math.cos(a + o) * 17} cy={p.y + Math.sin(a + o) * 17} r={5} className={fill} />
      ))}
    </g>
  );
}

function BitTag({ x, t, from, side, text }: { x: number; t: number; from: number; side: Viewer; text: string }) {
  const p = eSnap(seg(t, from, from + 500));
  if (p <= 0) return null;
  return (
    <text x={x} y={600} textAnchor="middle"
          className={`font-mono text-2xl font-bold ${side === "alice" ? "fill-actor-alice" : "fill-actor-bob"}`}
          style={{ opacity: Math.min(1, p), transform: `scale(${p})`, transformOrigin: `${x}px 590px` }}>{text}</text>
  );
}

/** H 閘從規則表飛到 qubit 上,停一下再淡出 */
function GateDrop({ t, from, src, dst, cls }: { t: number; from: number; src: P; dst: P; cls: string }) {
  const show = seg(t, from, from + 200) * (1 - seg(t, from + 2_000, from + 2_500));
  if (show <= 0) return null;
  const p = lerpP(src, dst, eTravel(seg(t, from + 200, from + 1_000)));
  const land = seg(t, from + 1_000, from + 1_300);
  const sc = 1 + 0.25 * Math.sin(land * Math.PI);
  return (
    <g style={{ opacity: show, transform: `scale(${sc})`, transformOrigin: `${p.x}px ${p.y}px` }}>
      <Glow id={`sc-g-gate${from}`} {...around(p, 32)} />
      <rect x={p.x - 32} y={p.y - 32} width={64} height={64} rx={14} className={cls} filter={`url(#sc-g-gate${from})`} />
      <text x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" className="fill-bg-base font-display text-3xl font-bold">H</text>
    </g>
  );
}

function Gauge({ y, label, value, op, note, danger }: { y: number; label: string; value: number; op: number; note: string; danger: boolean }) {
  if (op <= 0) return null;
  const x = 550, w = 500;
  return (
    <g style={{ opacity: op }}>
      <text x={x} y={y - 14} className="fill-fg-muted text-lg">{label}</text>
      <rect x={x} y={y} width={w} height={20} rx={6} className="fill-bg-raised" />
      <rect x={x} y={y} width={Math.max(0, w * value)} height={20} rx={6} className={danger ? "fill-state-danger" : "fill-state-ok"}
            filter={danger ? `url(#sc-g-gauge${y})` : undefined} />
      {danger && <Glow id={`sc-g-gauge${y}`} x={x} y={y} w={w * value} h={20} />}
      {/* 門檻 11%,刻度 0–50%(同 ErrorRateGauge) */}
      <rect x={x + w * 0.22 - 1.5} y={y - 8} width={3} height={36} className="fill-state-warn" />
      <text x={x + w + 16} y={y + 17} className={`font-mono text-xl font-bold ${danger ? "fill-state-danger" : "fill-state-ok"}`}>{note}</text>
    </g>
  );
}

/** 逐字出現的一行字 */
function Typed({ x, y, text, t, from, dur = 900, cls }: { x: number; y: number; text: string; t: number; from: number; dur?: number; cls: string }) {
  const chars = Array.from(text);
  const k = Math.floor(seg(t, from, from + dur) * chars.length);
  if (k <= 0) return null;
  return <text x={x} y={y} className={cls}>{chars.slice(0, k).join("")}</text>;
}

// ---- 各步驟 ------------------------------------------------------------------
/** 1:公式 */
function Step1({ t }: { t: number }) {
  const chars = Array.from(S.show.formula);
  const k = Math.floor(seg(t, at(1, 2_400), at(1, 4_200)) * chars.length);
  const op = vis(t, 1, 2_200);
  const caret = k < chars.length || Math.floor(t / 400) % 2 === 0;
  return (
    <text x={C.x} y={200} textAnchor="middle" className="font-mono text-2xl font-bold" fill="url(#sc-grad)" style={{ opacity: op }}>
      {chars.slice(0, k).join("")}<tspan className="fill-accent" style={{ opacity: caret ? 1 : 0 }}>▍</tspan>
    </text>
  );
}

/** 2:封包透視 */
function Step2({ t }: { t: number }) {
  const op = eSettle(vis(t, 2, 1_500));
  const x0 = 620, y0 = 46, cell = 34;
  return (
    <Panel x={x0} y={y0} w={360} h={276} op={op} cls="stroke-actor-eve">
      <text x={x0 + 24} y={y0 + 40} className="fill-actor-eve text-xl font-bold">◇ {S.show.packet}</text>
      <text x={x0 + 24} y={y0 + 78} className="fill-fg-primary font-mono text-lg">handles: q.b1 q.b2</text>
      {Array.from({ length: 16 }, (_, i) => {
        const r = Math.floor(i / 4), c = i % 4;
        const diag = r === c;
        // 對角線的 ¼ 像雜訊一樣閃:看起來完全隨機
        const shimmer = diag ? 0.55 + 0.45 * Math.abs(wave(t, 90 + i, i)) : 0.35;
        return (
          <text key={i} x={x0 + 120 + c * cell * 1.3} y={y0 + 120 + r * cell} textAnchor="middle"
                className={`font-mono text-lg ${diag ? "fill-accent" : "fill-fg-faint"}`} style={{ opacity: shimmer }}>
            {diag ? "¼" : "0"}
          </text>
        );
      })}
      <text x={x0 + 24} y={y0 + 120 + 1.5 * cell} dominantBaseline="central" className="fill-fg-muted font-mono text-xl">ρ =</text>
      <text x={x0 + 24} y={y0 + 256} className="fill-fg-muted text-lg">{S.show.rhoNote}</text>
    </Panel>
  );
}

/** 3–5:Bob 的兩條鏈(右下),擲硬幣選鏈;第 5 步 KEY 鏈的 s 從 0 變 1 */
function Chains({ t }: { t: number }) {
  const op = seg(t, at(3), at(3, 400)) * (1 - seg(t, at(6) - 400, at(6)));
  const x0 = 960, y0 = 620;
  const flip = at(3, 1_200), land = at(3, 3_400);
  const local = t - flip;
  const spinning = t >= flip && t < land;
  const face = spinning ? (Math.floor(local / 180) % 2 === 0 ? "K" : "C") : "K";
  const coinScale = spinning ? Math.max(0.05, Math.abs(Math.cos((local * Math.PI) / 180))) : Math.max(0.05, eSnap(seg(t, land, land + 400)));
  const picked = t >= land;
  const flipS = at(5, 2_500);
  const keyS = t >= flipS ? 1 : 0;
  const pop = 1 + 0.5 * Math.sin(seg(t, flipS, flipS + 500) * Math.PI);
  return (
    <Panel x={x0} y={y0} w={440} h={240} op={op} cls="stroke-actor-bob">
      <text x={x0 + 24} y={y0 + 40} className="fill-actor-bob text-xl font-bold">{S.show.chains}</text>
      {[S.show.keyChain, S.show.checkChain].map((name, i) => (
        <g key={name}>
          {picked && i === 0 && <rect x={x0 + 14} y={y0 + 62} width={300} height={48} rx={10} className="fill-chain-key/15 stroke-chain-key" strokeWidth={2} />}
          <text x={x0 + 30} y={y0 + 94 + i * 56} className={`text-xl font-bold ${i === 0 ? "fill-chain-key" : "fill-chain-check"}`}>{name}</text>
          <text x={x0 + 186} y={y0 + 94 + i * 56} className="fill-fg-primary font-mono text-xl">s =</text>
          <text x={x0 + 280} y={y0 + 94 + i * 56} textAnchor="middle" className="fill-fg-primary font-mono text-2xl font-bold"
                style={i === 0 ? { transform: `scale(${pop})`, transformOrigin: `${x0 + 280}px ${y0 + 86}px` } : undefined}>
            {i === 0 ? keyS : 1}
          </text>
        </g>
      ))}
      {/* 硬幣 */}
      <g style={{ opacity: t >= flip ? 1 : 0, transform: `scaleX(${coinScale})`, transformOrigin: `${x0 + 375}px ${y0 + 120}px` }}>
        <circle cx={x0 + 375} cy={y0 + 120} r={36} className={face === "K" ? "fill-chain-key" : "fill-chain-check"} />
        <text x={x0 + 375} y={y0 + 120} textAnchor="middle" dominantBaseline="central" className="fill-bg-base font-display text-2xl font-bold">{face}</text>
      </g>
      <text x={x0 + 24} y={y0 + 214} className="fill-fg-muted text-lg" style={{ opacity: seg(t, land + 300, land + 700) }}>{S.show.thisRound}</text>
    </Panel>
  );
}

/** 4:Bob 的閘規則 + 四個分支塌縮 */
function Step4({ t }: { t: number }) {
  const op = vis(t, 4);
  const x0 = 520, y0 = 60;
  const ring = seg(t, COLLAPSE, COLLAPSE + 1_100);
  const col = eSettle(seg(t, COLLAPSE, COLLAPSE + 600));
  return (
    <g>
      <Panel x={x0} y={y0} w={560} h={210} op={op} cls="stroke-actor-bob">
        <text x={x0 + 24} y={y0 + 40} className="fill-actor-bob text-xl font-bold">{S.show.bobRule}</text>
        <rect x={x0 + 14} y={y0 + 66} width={532} height={54} rx={10} className="fill-accent/15 stroke-accent" strokeWidth={2}
              style={{ opacity: seg(t, at(4, 600), at(4, 900)) }} />
        {S.show.ruleB.map((r, i) => (
          <text key={r} x={x0 + 36} y={y0 + 102 + i * 62} className={`font-mono text-2xl font-bold ${i === 0 ? "fill-fg-primary" : "fill-fg-faint"}`}>{r}</text>
        ))}
        <text x={x0 + 530} y={y0 + 102} textAnchor="end" className="fill-accent text-lg font-bold" style={{ opacity: seg(t, at(4, 600), at(4, 900)) }}>{S.show.nowS0}</text>
      </Panel>
      {/* 疊加:干涉漣漪 */}
      {t > at(4, 2_600) && t < COLLAPSE && [0, 1, 2].map((k) => {
        const ph = ((((t - at(4, 2_600)) / 1_200) + k / 3) % 1 + 1) % 1;
        return <ellipse key={k} cx={C.x} cy={C.y} rx={40 + ph * 280} ry={30 + ph * 210} fill="none" strokeWidth={2}
                        className="stroke-accent-2" style={{ opacity: (1 - ph) * 0.45 }} />;
      })}
      {BRANCH.map((b, i) => {
        const appear = eSnap(seg(t, at(4, 2_600 + i * 120), at(4, 3_100 + i * 120)));
        if (appear <= 0 || op <= 0) return null;
        const ang = (i / 4) * 2 * Math.PI + (2 * Math.PI * 6 * t) / L;
        const home = { x: C.x + Math.cos(ang) * 200, y: C.y + Math.sin(ang) * 125 };
        const hit = i === HIT;
        const p = hit ? lerpP(home, C, eSnap(seg(t, COLLAPSE, COLLAPSE + 600))) : home;
        const s = appear * (hit ? lerp(1, 1.7, col) : 1 - col);
        return (
          <g key={b} style={{ opacity: (hit ? 1 : 1 - col) * op * (t < COLLAPSE ? 0.8 : 1),
                              transform: `scale(${s})`, transformOrigin: `${p.x}px ${p.y}px` }}>
            <rect x={p.x - 52} y={p.y - 34} width={104} height={68} rx={14} strokeWidth={2}
                  className={hit && t >= COLLAPSE ? "fill-accent/20 stroke-accent" : "fill-bg-panel stroke-line"} />
            <text x={p.x} y={p.y - 4} textAnchor="middle" dominantBaseline="central" className="fill-fg-primary font-mono text-2xl font-bold">{b}</text>
            <text x={p.x} y={p.y + 22} textAnchor="middle" className="fill-fg-muted font-mono text-sm">{t < COLLAPSE ? S.show.quarter : ""}</text>
          </g>
        );
      })}
      {t >= COLLAPSE && ring < 1 && (
        <g>
          <Glow id="sc-g-ring" {...around(C, 25 + eSettle(ring) * 700)} />
          <circle cx={C.x} cy={C.y} r={20 + eSettle(ring) * 700} fill="none" strokeWidth={10 * (1 - ring)}
                  className="stroke-accent" filter="url(#sc-g-ring)" style={{ opacity: 1 - ring }} />
        </g>
      )}
      <text x={C.x} y={C.y + 130} textAnchor="middle" className="fill-accent text-xl font-bold"
            style={{ opacity: seg(t, COLLAPSE + 500, COLLAPSE + 1_000) * op }}>{S.show.together}</text>
    </g>
  );
}

/** 5:control bit 更新 */
function Step5({ t }: { t: number }) {
  const op = vis(t, 5);
  const x0 = 520, y0 = 60;
  return (
    <Panel x={x0} y={y0} w={560} h={270} op={op} cls="stroke-actor-bob">
      <text x={x0 + 24} y={y0 + 40} className="fill-actor-bob text-xl font-bold">{S.show.update}</text>
      <text x={x0 + 40} y={y0 + 108} className="font-mono text-3xl font-bold" fill="url(#sc-grad)">{S.show.xor}</text>
      <Typed x={x0 + 100} y={y0 + 170} text={S.show.xorNum} t={t} from={at(5, 1_200)} cls="fill-fg-primary font-mono text-3xl font-bold" />
      <text x={x0 + 40} y={y0 + 236} className="fill-chain-key text-xl font-bold" style={{ opacity: seg(t, at(5, 3_000), at(5, 3_400)) }}>
        {S.show.nextGate}
      </text>
    </Panel>
  );
}

/** 6–10:12 輪的鏈分配條。KEY 輪用上方弧線串起、CHECK 輪用下方弧線串起 = 雙鏈 */
function Strip({ t }: { t: number }) {
  const op = t < at(7) ? seg(t, at(6), at(6, 400)) : t < at(8) ? 1 - seg(t, at(7), at(7, 400)) : seg(t, at(8), at(8, 400));
  if (op <= 0) return null;
  const appear = (j: number) => at(6, 300 + j * 200);
  const links = (rounds: number[], up: boolean) => rounds.slice(1).map((j, i) => {
    const a = rounds[i];
    const d = seg(t, appear(j), appear(j) + 400);
    const x1 = boxX(a) + BOX / 2, x2 = boxX(j) + BOX / 2, y = up ? SY : SY + BOX;
    const bend = up ? -30 : 30;
    return (
      <path key={j} d={`M ${x1} ${y} Q ${(x1 + x2) / 2} ${y + bend * 1.6} ${x2} ${y}`} fill="none" strokeWidth={2.5}
            pathLength={1} strokeDasharray="1" strokeDashoffset={1 - d}
            className={up ? "stroke-chain-key" : "stroke-chain-check"} />
    );
  });
  return (
    <g style={{ opacity: op }}>
      {links(K_ROUNDS, true)}
      {links(C_ROUNDS, false)}
      {[...CHAINS].map((c, j) => {
        const p = eSnap(seg(t, appear(j), appear(j) + 300));
        const x = boxX(j);
        const isC = c === "C";
        const checkAt = isC ? at(8, 600 + C_ROUNDS.indexOf(j) * 250) : SAMPLE.includes(j) ? at(8, 3_200 + SAMPLE.indexOf(j) * 250) : Infinity;
        const brokenAt = BROKEN.includes(j) ? at(10, 3_000 + BROKEN.indexOf(j) * 300) : Infinity;
        const raw = RAW.includes(j) && t >= at(9, 300) && t < at(10);
        const sampled = SAMPLE.includes(j) && t >= checkAt && t < at(9);
        // 第 9 步只看金鑰,打勾先收起來;第 10 步 Eve 攪亂的 CHECK 輪打叉
        const mark = t >= brokenAt ? "✗" : t >= checkAt && (t < at(9) || (isC && t >= at(10))) ? "✓" : "";
        return (
          <g key={j} style={{ opacity: p > 0 ? 1 : 0, transform: `scale(${Math.max(p, 0.001)})`, transformOrigin: `${x + BOX / 2}px ${SY + BOX / 2}px` }}>
            {raw && <Glow id={`sc-g-box${j}`} x={x} y={SY} w={BOX} h={BOX} />}
            <rect x={x} y={SY} width={BOX} height={BOX} rx={12} strokeWidth={raw || sampled ? 3 : 2}
                  filter={raw ? `url(#sc-g-box${j})` : undefined}
                  className={sampled ? "fill-accent/15 stroke-accent" : isC ? "fill-chain-check/15 stroke-chain-check" : "fill-chain-key/15 stroke-chain-key"} />
            <text x={x + BOX / 2} y={SY + BOX / 2 + 1} textAnchor="middle" dominantBaseline="central"
                  className={`font-display text-2xl font-bold ${isC ? "fill-chain-check" : "fill-chain-key"}`}>{c}</text>
            {mark && (
              <g>
                <circle cx={x + BOX - 4} cy={SY + 4} r={15} className={mark === "✗" ? "fill-state-danger" : "fill-state-ok"} />
                <text x={x + BOX - 4} y={SY + 5} textAnchor="middle" dominantBaseline="central" className="fill-bg-base text-sm font-bold">{mark}</text>
              </g>
            )}
          </g>
        );
      })}
      {/* 第 1 輪 = 前面演的那一輪 */}
      <text x={boxX(0) + BOX / 2} y={SY + BOX + 62} textAnchor="middle" className="fill-accent text-lg font-bold"
            style={{ opacity: vis(t, 6, 600) }}>↑ {S.show.round1}</text>
    </g>
  );
}

/** 6:Bob 經古典通道公開鏈分配 */
function Step6({ t }: { t: number }) {
  const op = vis(t, 6, 3_600);
  if (op <= 0) return null;
  const p = eTravel(seg(t, at(6, 3_900), at(6, 5_500)));
  const cx = lerp(1180, 420, p);
  const [h, s0, chains] = S.show.announce;
  return (
    <g style={{ opacity: op }}>
      <g style={{ transform: `translateX(${cx - 800}px)` }}>
        <Glow id="sc-g-card" x={800 - 220} y={CY - 66} w={440} h={132} />
        <rect x={800 - 220} y={CY - 66} width={440} height={132} rx={18} strokeWidth={2} className="fill-bg-panel stroke-actor-bob" filter="url(#sc-g-card)" />
        <text x={800 - 196} y={CY - 26} className="fill-actor-bob text-lg font-bold">{h}</text>
        <text x={800 - 196} y={CY + 10} className="fill-fg-primary font-mono text-lg">{s0}</text>
        <text x={800 - 196} y={CY + 44} className="fill-fg-primary font-mono text-lg">{fmt(chains, { chains: CHAINS })}</text>
      </g>
      <text x={C.x} y={CY - 96} textAnchor="middle" className="fill-state-warn text-xl font-bold" style={{ opacity: seg(t, at(6, 4_800), at(6, 5_200)) }}>
        {S.show.secret}
      </text>
    </g>
  );
}

/** 7:Alice 解碼 */
function Step7({ t }: { t: number }) {
  const op = vis(t, 7);
  const x0 = 450, y0 = 40;
  const when = [300, 900, 2_800, 3_600, 4_800, 5_800];
  return (
    <Panel x={x0} y={y0} w={700} h={300} op={op} cls="stroke-actor-alice">
      {S.show.decode.map((l, i) => (
        <Typed key={i} x={x0 + 30} y={y0 + 50 + i * 46} text={l} t={t} from={at(7, when[i])} dur={500}
               cls={`font-mono text-xl ${i === 0 ? "font-bold fill-actor-alice" : i === 4 ? "font-bold fill-state-ok" : "fill-fg-primary"}`} />
      ))}
    </Panel>
  );
}

/** 8:兩個錯誤率 */
function Step8({ t }: { t: number }) {
  return (
    <g>
      <Gauge y={380} label={S.show.qc} value={0} op={vis(t, 8, 1_600)} note={S.show.zero} danger={false} />
      <Gauge y={480} label={S.show.qk} value={0} op={vis(t, 8, 4_200)} note={S.show.zero} danger={false} />
      <text x={C.x} y={580} textAnchor="middle" className="fill-state-ok text-2xl font-bold" style={{ opacity: vis(t, 8, 5_000) }}>{S.show.pass}</text>
    </g>
  );
}

/** 9:沒被抽查的 KEY 輪飛下來排成金鑰,再走後處理 */
function Step9({ t }: { t: number }) {
  const op = vis(t, 9);
  if (op <= 0) return null;
  const pitch = 40, x0 = C.x - ((RAW_BITS.length - 1) * pitch) / 2;
  const row = (y: number, side: Viewer) => RAW_BITS.map((bit, k) => {
    const j = RAW[Math.floor(k / 2)];
    const p = eTravel(seg(t, at(9, 800 + k * 150), at(9, 1_400 + k * 150)));
    if (p <= 0) return null;
    return (
      <text key={k} x={lerp(boxX(j) + BOX / 2, x0 + k * pitch, p)} y={lerp(SY + BOX / 2, y, p)} textAnchor="middle"
            className={`font-mono text-3xl font-bold ${side === "alice" ? "fill-actor-alice" : "fill-actor-bob"}`}>{bit}</text>
    );
  });
  return (
    <g style={{ opacity: op }}>
      <text x={x0 - 40} y={330} textAnchor="end" className="fill-actor-alice text-xl font-bold">{S.role.alice}</text>
      <text x={x0 - 40} y={400} textAnchor="end" className="fill-actor-bob text-xl font-bold">{S.role.bob}</text>
      {row(330, "alice")}
      {row(400, "bob")}
      <text x={C.x} y={460} textAnchor="middle" className="fill-state-ok text-2xl font-bold" style={{ opacity: seg(t, at(9, 2_600), at(9, 3_000)) }}>
        {S.show.keyMatch}
      </text>
      {S.show.post.map((name, i) => {
        const on = seg(t, at(9, 3_400 + i * 550), at(9, 3_700 + i * 550));
        const x = C.x + (i - 1.5) * 190;
        const last = i === S.show.post.length - 1;
        return (
          <g key={name} style={{ opacity: 0.3 + 0.7 * on }}>
            {i > 0 && <text x={x - 95} y={566} textAnchor="middle" dominantBaseline="central" className="fill-fg-faint text-xl">→</text>}
            <rect x={x - 76} y={540} width={152} height={52} rx={26} strokeWidth={2}
                  className={last ? "fill-chain-key/20 stroke-chain-key" : "fill-bg-panel stroke-accent"} filter={on >= 1 && last ? "url(#sc-g-pill)" : undefined} />
            {on >= 1 && last && <Glow id="sc-g-pill" x={x - 76} y={540} w={152} h={52} />}
            <text x={x} y={567} textAnchor="middle" dominantBaseline="central" className={`text-lg font-bold ${last ? "fill-chain-key" : "fill-fg-primary"}`}>{name}</text>
          </g>
        );
      })}
    </g>
  );
}

/** 10:Eve 測量重送 → CHECK 錯誤率衝過門檻 → 中止 */
function Step10({ t }: { t: number }) {
  if (t < at(10)) return null;
  const eve = eSnap(seg(t, at(10, 500), at(10, 1_100)));
  const fly = eTravel(seg(t, at(10, 1_200), at(10, 2_800)));
  const hitAt = at(10, 2_000);
  const hit = t >= hitAt;
  const dot = lerpP(A, B, fly);
  const burst = seg(t, hitAt, hitAt + 700);
  const stamp = seg(t, at(10, 4_800), at(10, 5_200));
  return (
    <g>
      {fly > 0 && fly < 1 && (
        <g style={{ transform: hit ? `translate(${wave(t, 900) * 4}px, ${wave(t, 700) * 4}px)` : undefined }}>
          {[-14, 14].map((dy) => (
            <g key={dy}>
              <Glow id={`sc-g-dot${dy}`} {...around({ x: dot.x, y: dot.y + dy }, 11)} />
              <circle cx={dot.x} cy={dot.y + dy} r={11} className={hit ? "fill-state-danger" : "fill-actor-bob"} filter={`url(#sc-g-dot${dy})`} />
            </g>
          ))}
        </g>
      )}
      {hit && burst < 1 && (
        <circle cx={C.x} cy={C.y} r={30 + burst * 160} fill="none" strokeWidth={6 * (1 - burst)} className="stroke-actor-eve" style={{ opacity: 1 - burst }} />
      )}
      {eve > 0 && (
        <g style={{ transform: `translateY(${lerp(-480, 0, eve)}px)` }}>
          <rect x={C.x - 30} y={C.y - 30} width={60} height={60} rx={10} transform={`rotate(45 ${C.x} ${C.y})`}
                className="fill-actor-eve" filter="url(#sc-g-eve)" />
          {/* 旋轉 45° 後外框變成 ±42:範圍取大一點,不管瀏覽器在旋轉前或後算都包得住 */}
          <Glow id="sc-g-eve" {...around(C, 43)} />
          <text x={C.x} y={C.y} textAnchor="middle" dominantBaseline="central" className="fill-bg-base font-display text-2xl font-bold">E</text>
          <text x={C.x} y={C.y + 72} textAnchor="middle" className="fill-actor-eve text-xl font-bold">{S.show.eve}</text>
        </g>
      )}
      <Gauge y={590} label={S.show.qc} value={eSettle(seg(t, at(10, 3_600), at(10, 4_600))) * 0.55}
             op={seg(t, at(10, 3_400), at(10, 3_700))} note={t >= at(10, 4_300) ? S.show.over : ""} danger />
      {stamp > 0 && (
        <g style={{ opacity: Math.min(1, stamp * 3), transform: `rotate(-8deg) scale(${lerp(2.4, 1, eSnap(stamp))})`,
                    transformOrigin: `${C.x}px 260px` }}>
          <rect x={C.x - 150} y={215} width={300} height={90} rx={16} className="fill-bg-base stroke-state-danger" strokeWidth={6} />
          <text x={C.x} y={260} textAnchor="middle" dominantBaseline="central" className="fill-state-danger font-display text-3xl font-bold">
            {S.show.caught}
          </text>
        </g>
      )}
      <text x={C.x} y={680} textAnchor="middle" className="fill-state-danger text-2xl font-bold" style={{ opacity: seg(t, at(10, 5_500), at(10, 5_900)) }}>
        {S.show.abort}
      </text>
    </g>
  );
}
