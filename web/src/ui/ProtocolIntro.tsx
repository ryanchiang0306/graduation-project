import { useEffect, useState } from "react";
import { useReducedMotion } from "./motion";
import { fmt, S } from "./strings";

/** 每一句停留多久(ms) */
const DWELL = 5200;
/** 每一句進來後,第二段動作要等多久(讓觀眾先讀到字) */
const LATE = [80, 60, 900, 700];

/** 場景座標(SVG viewBox 760×240) */
const A_X = 145, B_X = 215, MOVE = 400, Y1 = 82, Y2 = 138, MID = 110;
const T_FROM = 160, T_LEN = 440, T_SHORT = 40;

/**
 * Stage 等待開始時的開場:同一個場景(Alice — 通道 — Bob)配四句話輪播,
 * 讓觀眾掃 QR code 之前就知道等一下要看什麼。純教學示意,不讀任何執行中的資料。
 */
export function ProtocolIntro() {
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  const [late, setLate] = useState(false);
  const [paused, setPaused] = useState(false);
  const steps = S.intro.steps;

  useEffect(() => {
    setLate(false);
    const t = window.setTimeout(() => setLate(true), reduced ? 0 : LATE[step]);
    return () => window.clearTimeout(t);
  }, [step, reduced]);

  useEffect(() => {
    if (paused) return;
    const t = window.setTimeout(() => setStep((s) => (s + 1) % steps.length), DWELL);
    return () => window.clearTimeout(t);
  }, [step, paused, steps.length]);

  const shown = step > 0 || late;
  const moved = step >= 2 || (step === 1 && late);
  const measured = step === 2 && late;
  const eve = step === 3;
  const cut = eve && late;
  const threadOn = shown && !measured && !cut;
  const t = (ms: number) => ({ transitionDuration: reduced ? "0ms" : `${ms}ms` });

  return (
    <div className="flex flex-col gap-4">
      <div className="text-gradient font-display text-xl font-bold">{S.intro.title}</div>
      <svg viewBox="0 0 760 240" className="h-auto w-full" role="img" aria-label={S.intro.scene}>
        <defs>
          {/* 遮罩只看亮度,白色 = 顯示;不是畫面色彩 */}
          {/* 水平線的外框高度是 0,遮罩範圍要用整個畫布,不然什麼都不顯示 */}
          <mask id="intro-thread-mask" maskUnits="userSpaceOnUse" x={0} y={0} width={760} height={240}>
            <rect x={T_FROM} y={MID - 20} width={T_LEN} height={40} fill="white" className="intro-t"
                  style={{ transformBox: "view-box", transformOrigin: `${T_FROM}px ${MID}px`,
                           transform: `scaleX(${moved ? 1 : T_SHORT / T_LEN})`,
                           transitionTimingFunction: "var(--tk-ease-travel)", ...t(2200) }} />
          </mask>
        </defs>

        <line x1={70} y1={MID} x2={690} y2={MID} className="stroke-line" strokeWidth={2} />
        <Node x={70} letter="A" name={S.role.alice} cls="fill-actor-alice" />
        <Node x={690} letter="B" name={S.role.bob} cls="fill-actor-bob" />

        <line x1={T_FROM} y1={MID} x2={T_FROM + T_LEN} y2={MID} mask="url(#intro-thread-mask)" strokeWidth={3}
              strokeDasharray="8 10" strokeLinecap="round"
              className={`intro-t ${cut ? "stroke-state-danger" : "stroke-accent-2 anim-thread"}`}
              style={{ opacity: threadOn ? 1 : 0,
                       // 被偷看:先變紅,停半秒讓人看到「斷了」,再消失
                       transition: reduced ? "none"
                         : `opacity var(--tk-motion-story) var(--tk-ease-settle) ${cut ? 500 : 0}ms, stroke var(--tk-motion-normal)` }} />

        <g className="intro-t" style={{ opacity: shown ? 1 : 0, ...t(700) }}>
          <Qubit x={A_X} y={Y1} side="alice" set={measured} />
          <Qubit x={A_X} y={Y2} side="alice" set={measured} />
        </g>
        <g className="intro-t" style={{ opacity: shown ? 1 : 0, transform: `translateX(${moved ? MOVE : 0}px)`,
                                         transitionTimingFunction: "var(--tk-ease-travel)", ...t(2200) }}>
          <Qubit x={B_X} y={Y1} side="bob" set={measured} />
          <Qubit x={B_X} y={Y2} side="bob" set={measured} />
          <text x={B_X} y={50} textAnchor="middle" className="intro-t fill-fg-muted font-mono text-sm"
                style={{ opacity: step === 1 ? 1 : 0, ...t(400) }}>{S.intro.rho}</text>
        </g>

        <g className="intro-t" style={{ opacity: eve ? 1 : 0, ...t(400) }}>
          <rect x={364} y={176} width={32} height={32} rx={5} transform="rotate(45 380 192)" className="fill-actor-eve" />
          <text x={380} y={193} textAnchor="middle" dominantBaseline="central" className="fill-bg-base font-bold">E</text>
          <text x={380} y={234} textAnchor="middle" className="fill-actor-eve text-sm font-bold">{S.intro.eve}</text>
        </g>

        <g className="intro-t" style={{ opacity: cut ? 1 : 0, ...t(400) }}>
          <text x={470} y={186} className="fill-fg-muted text-sm">{S.intro.rate}</text>
          <rect x={470} y={196} width={180} height={12} rx={4} className="fill-bg-raised" />
          <rect x={470} y={196} width={180} height={12} rx={4} className="intro-t fill-state-danger"
                style={{ transformBox: "fill-box", transformOrigin: "left", transform: `scaleX(${cut ? 0.48 : 0})`,
                         transitionTimingFunction: "var(--tk-ease-settle)", ...t(1400) }} />
          {/* 門檻 11%,刻度 0–50%(同 ErrorRateGauge) */}
          <rect x={509} y={190} width={2} height={24} className="fill-state-warn" />
          <text x={660} y={207} className="fill-state-danger text-sm font-bold">{S.intro.caught}</text>
        </g>
      </svg>

      <div className="flex min-h-36 flex-col gap-2" aria-live="polite">
        <span className="font-mono text-base text-fg-faint">{step + 1} / {steps.length}</span>
        <span key={step} className="anim-pop font-display text-2xl font-bold">{steps[step].say}</span>
        <span className="text-lg leading-relaxed text-fg-muted">{steps[step].sub}</span>
      </div>

      <div className="flex items-center gap-2">
        {steps.map((_, i) => (
          <button key={i} type="button" aria-label={fmt(S.intro.step, { i: i + 1 })} aria-current={i === step}
                  onClick={() => setStep(i)}
                  className={`relative h-2 w-12 overflow-hidden rounded-full ${i < step ? "bg-accent/60" : "bg-bg-raised"}`}>
            {i === step && (
              <span key={`${step}-${paused}`}
                    className={`absolute inset-0 bg-accent ${paused || reduced ? "" : "anim-progress"}`}
                    style={{ ["--intro-dur" as string]: `${DWELL}ms`, transform: paused || reduced ? "scaleX(1)" : undefined }} />
            )}
          </button>
        ))}
        <button type="button" className="ml-auto rounded-full border border-line px-4 py-1 text-base text-fg-muted hover:text-fg-primary"
                onClick={() => setPaused((p) => !p)}>
          {paused ? S.intro.play : S.intro.pause}
        </button>
      </div>
    </div>
  );
}

function Node({ x, letter, name, cls }: { x: number; letter: string; name: string; cls: string }) {
  return (
    <g>
      <circle cx={x} cy={MID} r={30} className={cls} />
      <text x={x} y={MID} textAnchor="middle" dominantBaseline="central" className="fill-bg-base font-display text-xl font-bold">{letter}</text>
      <text x={x} y={MID + 52} textAnchor="middle" className="fill-fg-muted text-sm">{name}</text>
    </g>
  );
}

function Qubit({ x, y, side, set }: { x: number; y: number; side: "alice" | "bob"; set: boolean }) {
  const stroke = side === "alice" ? "stroke-actor-alice" : "stroke-actor-bob";
  const fill = set ? (side === "alice" ? "fill-actor-alice" : "fill-actor-bob") : "fill-bg-base";
  return <circle cx={x} cy={y} r={16} strokeWidth={2} className={`intro-t ${stroke} ${fill}`} />;
}
