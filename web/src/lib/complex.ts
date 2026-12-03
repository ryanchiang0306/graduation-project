import type { Complex, Matrix } from "./types";

const TOL = 1e-9; // 顯示用;JSON 往返後的容差比後端 1e-12 寬

function mul(a: Complex, b: Complex): Complex {
  return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
}

/** max |U†U − I| ≤ TOL */
export function isUnitary(m: Matrix): boolean {
  const n = m.dim;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      let re = 0, im = 0;
      for (let k = 0; k < n; k++) {
        const a = m.data[k][i];
        const [r, s] = mul([a[0], -a[1]], m.data[k][j]);
        re += r; im += s;
      }
      if (Math.abs(re - (i === j ? 1 : 0)) > TOL || Math.abs(im) > TOL) return false;
    }
  }
  return true;
}

/** Tr(ρ²) */
export function purity(m: Matrix): number {
  let t = 0;
  for (let i = 0; i < m.dim; i++) for (let k = 0; k < m.dim; k++) t += mul(m.data[i][k], m.data[k][i])[0];
  return t;
}

const SQ = Math.SQRT1_2;

function real(x: number): string {
  if (Math.abs(x) < 1e-12) return "0";
  if (Math.abs(Math.abs(x) - SQ) < 1e-9) return `${x < 0 ? "−" : ""}1/√2`;
  if (Math.abs(Math.abs(x) - 0.5) < 1e-12) return `${x < 0 ? "−" : ""}1/2`;
  if (Math.abs(Math.abs(x) - 0.25) < 1e-12) return `${x < 0 ? "−" : ""}1/4`;
  const s = Number.isInteger(x) ? String(Math.abs(x)) : Math.abs(x).toFixed(3);
  return `${x < 0 ? "−" : ""}${s}`;
}

export function formatComplex([re, im]: Complex): string {
  if (Math.abs(im) < 1e-12) return real(re);
  if (Math.abs(re) < 1e-12) return `${real(im)}i`;
  return `${real(re)}${im < 0 ? "−" : "+"}${real(Math.abs(im))}i`;
}

export function sign([re, im]: Complex): -1 | 0 | 1 {
  if (Math.abs(re) < 1e-12 && Math.abs(im) < 1e-12) return 0;
  return re < -1e-12 ? -1 : 1;
}

/** 計算基底標籤 |00⟩ ... */
export function ket(i: number, nQubits: number): string {
  return `|${i.toString(2).padStart(nQubits, "0")}⟩`;
}
