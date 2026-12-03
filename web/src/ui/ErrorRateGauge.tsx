import { exceeds, fraction, percent, toUnit } from "../lib/ratio";
import type { Ratio } from "../lib/types";
import { S } from "./strings";

/** 錯誤率 + 門檻線。刻度 0..50%(協定錯誤率理論上不超過 1/2)。 */
export function ErrorRateGauge({ label, rate, threshold, large = false }: {
  label: string; rate: Ratio | null; threshold: Ratio | null; large?: boolean;
}) {
  const scale = 0.5;
  const pos = (r: Ratio) => `${Math.min(100, (toUnit(r) / scale) * 100)}%`;
  const over = rate && threshold ? exceeds(rate, threshold) : false;
  const tone = !rate ? "bg-fg-faint" : over ? "bg-state-danger" : "bg-state-ok";
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2">
        <span className={large ? "text-xl" : "text-base"}>{label}</span>
        <span className={`font-mono font-bold ${large ? "text-2xl" : "text-lg"} ${over ? "text-state-danger" : rate ? "text-state-ok" : "text-fg-faint"}`}>
          {rate ? `${percent(rate)} (${fraction(rate)})` : S.test.pending}
        </span>
      </div>
      <div className={`relative w-full rounded-sm bg-bg-raised ${large ? "h-6" : "h-3"}`}>
        {rate && <div className={`absolute inset-y-0 left-0 rounded-sm ${tone}`} style={{ width: pos(rate) }} />}
        {threshold && (
          <div className="absolute -inset-y-1 w-0.5 bg-state-warn" style={{ left: pos(threshold) }}
               title={`${S.test.threshold} ${percent(threshold)}`} />
        )}
      </div>
      {threshold && <div className="text-sm text-fg-muted">{S.test.threshold} {percent(threshold)}</div>}
    </div>
  );
}
