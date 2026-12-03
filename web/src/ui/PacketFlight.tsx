import { useEffect, useState } from "react";
import type { PacketTapped } from "../lib/types";
import { useReducedMotion } from "./motion";
import { S } from "./strings";

/**
 * 同時在飛的封包上限:「快」速度一秒可能近百輪。滿了就先不發新的點(略過那幾輪),
 * 不會把已經在飛的點提早拿掉——畫出來的每一顆都飛到底。
 */
const MAX_IN_FLIGHT = 24;

type Dot = { seq: number; round: number };

/**
 * 封包從 Alice 飛到 Bob。每個封包一顆點,各自飛到底才消失——
 * 下一個封包來了不會把上一顆拉回起點(速度快時看起來是一串光點)。
 * 時長 motion-story、曲線 ease-travel;reduced-motion 時不畫飛行(UI 規則 §4)。
 */
export function PacketFlight({ seq, round, tapped }: { seq: number; round: number; tapped: PacketTapped | null }) {
  const reduced = useReducedMotion();
  const [dots, setDots] = useState<Dot[]>([]);
  useEffect(() => {
    if (seq <= 0 || reduced) { setDots([]); return; }   // 減少動態:不飛,只亮終點
    setDots((d) => (d.length >= MAX_IN_FLIGHT || d.some((x) => x.seq === seq) ? d : [...d, { seq, round }]));
  }, [seq, round, reduced]);
  const land = (s: number) => setDots((d) => d.filter((x) => x.seq !== s));

  const eve = tapped && tapped.action !== "pass";
  return (
    <div className="flex flex-col gap-1">
      <div className="relative h-4 w-full overflow-hidden">
        <div className="absolute inset-x-0 top-1/2 h-0.5 bg-line" />
        {/* 終點:最後一顆落地後留在這裡,表示「上一個封包已送達」 */}
        {seq > 0 && dots.length === 0 && (
          <span className={`absolute right-0 top-0 h-3.5 w-3.5 rounded-full ${eve ? "bg-actor-eve" : "bg-accent"}`} />
        )}
        {/* 外層寬度 = 軌道 − 點寬,用 translateX(0 → 100%) 飛:只動 transform,不會每幀重排版面 */}
        {dots.map((d) => (
          <span key={d.seq} onAnimationEnd={() => land(d.seq)} className="anim-packet absolute inset-y-0 left-0 right-3.5">
            <span className={`absolute left-0 top-0 h-3.5 w-3.5 rounded-full ${
              d.round === round && eve ? "bg-actor-eve" : "bg-accent"}`} />
          </span>
        ))}
      </div>
      <div className="flex justify-between text-sm text-fg-muted">
        <span>{S.role.alice}</span>
        <span className="font-mono">{round > 0 ? `#${round}` : ""}{eve ? ` · ${S.tap.mark}` : ""}</span>
        <span>{S.role.bob}</span>
      </div>
    </div>
  );
}
