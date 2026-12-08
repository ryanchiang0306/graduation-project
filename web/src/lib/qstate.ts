/**
 * 教學用的態計算:只從「公開的資源定義」加上「這個畫面本來就看得到的閘與測量結果」推算,
 * 不讀執行中的聯合態(Substrate 沒有那種端點)。算出來的是無竊聽的理想情況。
 * 慣例同 core/qmath:qubit 0 = 最左 = 最高位元。前面的 qubit 是 Alice 的,後 k 顆是 Bob 的。
 */
import type { Bit, Complex, Matrix } from "./types";

export type Vec = Complex[];

const EPS = 1e-9;

function cmul(a: Complex, b: Complex): Complex {
  return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
}

function abs2(a: Complex): number {
  return a[0] * a[0] + a[1] * a[1];
}

function bitsOf(i: number, n: number): Bit[] {
  return Array.from({ length: n }, (_, q) => ((i >> (n - 1 - q)) & 1) as Bit);
}

/** 把 gate 作用在最後 log2(gate.dim) 顆 qubit 上 */
export function applyLast(state: Vec, gate: Matrix): Vec {
  const d = gate.dim;
  const out: Vec = state.map(() => [0, 0]);
  for (let a = 0; a < state.length / d; a++) {
    for (let r = 0; r < d; r++) {
      let acc: Complex = [0, 0];
      for (let c = 0; c < d; c++) {
        const t = cmul(gate.data[r][c], state[a * d + c]);
        acc = [acc[0] + t[0], acc[1] + t[1]];
      }
      out[a * d + r] = acc;
    }
  }
  return out;
}

export interface Branch {
  /** 最後 k 顆 qubit 的 Z 基底測量結果 */
  outcome: Bit[];
  prob: number;
  /** 測到 outcome 之後,前面那幾顆 qubit 剩下的態(已正規化) */
  rest: Vec;
}

/** 對最後 k 顆 qubit 做 Z 基底測量,列出每種結果(機率為 0 的不列) */
export function branches(state: Vec, k: number): Branch[] {
  const d = 1 << k;
  const out: Branch[] = [];
  for (let b = 0; b < d; b++) {
    const rest: Vec = [];
    for (let a = 0; a < state.length / d; a++) rest.push(state[a * d + b]);
    const prob = rest.reduce((s, x) => s + abs2(x), 0);
    if (prob < EPS) continue;
    const norm = Math.sqrt(prob);
    out.push({ outcome: bitsOf(b, k), prob, rest: rest.map(([re, im]) => [re / norm, im / norm]) });
  }
  return out;
}

/** 單顆 qubit 的常見態,用來把乘積態寫成 |0⟩⊗|−⟩ 這種人看得懂的樣子 */
const SINGLE: { name: string; v: Vec }[] = [
  { name: "|0⟩", v: [[1, 0], [0, 0]] },
  { name: "|1⟩", v: [[0, 0], [1, 0]] },
  { name: "|+⟩", v: [[Math.SQRT1_2, 0], [Math.SQRT1_2, 0]] },
  { name: "|−⟩", v: [[Math.SQRT1_2, 0], [-Math.SQRT1_2, 0]] },
];

function kron(a: Vec, b: Vec): Vec {
  return a.flatMap((x) => b.map((y) => cmul(x, y)));
}

/** 若 state 是 {|0⟩,|1⟩,|+⟩,|−⟩} 的乘積態(差一個 ±1 整體相位),回傳每顆的名字 */
export function productNames(state: Vec): string[] | null {
  const n = Math.round(Math.log2(state.length));
  if (n < 1 || n > 3) return null;
  const combos = (m: number): number[][] =>
    m === 0 ? [[]] : combos(m - 1).flatMap((c) => SINGLE.map((_, i) => [...c, i]));
  for (const c of combos(n)) {
    const v = c.map((i) => SINGLE[i].v).reduce(kron);
    for (const s of [1, -1]) {
      if (v.every((x, i) => Math.abs(s * x[0] - state[i][0]) < EPS && Math.abs(s * x[1] - state[i][1]) < EPS)) {
        return c.map((i) => SINGLE[i].name);
      }
    }
  }
  return null;
}

export interface Term {
  index: number;
  amp: Complex;
}

export function terms(state: Vec): Term[] {
  return state.map((amp, index) => ({ amp, index })).filter(({ amp }) => abs2(amp) > EPS);
}

/** 所有非零振幅的大小都一樣時,回傳那個大小(用來提出公因數 ½、1/√2…) */
export function commonMagnitude(state: Vec): number | null {
  const ms = terms(state).map(({ amp }) => Math.sqrt(abs2(amp)));
  if (!ms.length) return null;
  return ms.every((m) => Math.abs(m - ms[0]) < EPS) ? ms[0] : null;
}

/** 2^(-j/2) 寫成 1、1/√2、1/2、1/(2√2)…;其他值寫小數 */
export function formatMagnitude(m: number): string {
  const j = Math.round(-2 * Math.log2(m));
  if (j < 0 || Math.abs(m - 2 ** (-j / 2)) > EPS) return m.toFixed(3);
  if (j === 0) return "1";
  const whole = 2 ** Math.floor(j / 2);
  if (j % 2 === 0) return `1/${whole}`;
  return whole === 1 ? "1/√2" : `1/(${whole}√2)`;
}

/** 機率寫成分數(1/4、1/2…);不是 2 的冪次分之一就寫百分比 */
export function formatProb(p: number): string {
  for (const den of [1, 2, 4, 8, 16]) {
    const num = Math.round(p * den);
    if (Math.abs(num / den - p) < EPS) return num === den ? "1" : `${num}/${den}`;
  }
  return `${(p * 100).toFixed(1)}%`;
}
