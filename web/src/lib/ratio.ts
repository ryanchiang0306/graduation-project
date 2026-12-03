import type { Ratio } from "./types";

/** 比率用整數表示,只有顯示時才換成百分比。 */
export function percent(r: Ratio, digits = 1): string {
  if (r.den === 0) return "—";
  return `${((r.num / r.den) * 100).toFixed(digits)}%`;
}

export function fraction(r: Ratio): string {
  return `${r.num}/${r.den}`;
}

/** a > b ?(交叉相乘,不用浮點) */
export function exceeds(a: Ratio, b: Ratio): boolean {
  return a.num * b.den > b.num * a.den;
}

/** 0..1 之間給畫圖用 */
export function toUnit(r: Ratio): number {
  return r.den === 0 ? 0 : Math.min(1, Math.max(0, r.num / r.den));
}
