import { describe, expect, it } from "vitest";
import {
  applyLast, branches, commonMagnitude, formatMagnitude, formatProb, productNames, type Vec,
} from "./qstate";
import type { Bit, Matrix } from "./types";

const h = Math.SQRT1_2;
const C: Vec = Array.from({ length: 16 }, (_, i): [number, number] =>
  i === 0 || i === 6 || i === 9 ? [0.5, 0] : i === 15 ? [-0.5, 0] : [0, 0]);

function m(rows: number[][]): Matrix {
  return { dim: rows.length, data: rows.map((r) => r.map((x): [number, number] => [x, 0])) };
}
const HxI = m([[h, 0, h, 0], [0, h, 0, h], [h, 0, -h, 0], [0, h, 0, -h]]);
const IxH = m([[h, h, 0, 0], [h, -h, 0, 0], [0, 0, h, h], [0, 0, h, -h]]);

describe("qstate(論文 Eq.12–13、17–18)", () => {
  it("|C⟩ 的 Bob 端四種結果各 1/4,公因數 1/2", () => {
    expect(commonMagnitude(C)).toBeCloseTo(0.5);
    expect(formatMagnitude(0.5)).toBe("1/2");
    expect(branches(C, 2).map((b) => formatProb(b.prob))).toEqual(["1/4", "1/4", "1/4", "1/4"]);
  });

  it("Bob 套閘並測量後,Alice 套對應的閘一定測到唯一結果,且 R_s 換算後等於 Bob 的結果", () => {
    const R = (s: 0 | 1, [a1, a2]: Bit[]): Bit[] =>
      (s === 0 ? [a1 ^ a2, a1] : [a2, a1 ^ a2]) as Bit[];
    for (const s of [0, 1] as const) {
      const after = applyLast(C, s === 0 ? HxI : IxH);
      expect(formatMagnitude(commonMagnitude(after)!)).toBe("1/(2√2)");
      const bs = branches(after, 2);
      expect(bs).toHaveLength(4);
      for (const b of bs) {
        expect(productNames(b.rest)).not.toBeNull();         // Alice 剩下的是乘積態
        const alice = branches(applyLast(b.rest, s === 0 ? IxH : HxI), 2);
        expect(alice).toHaveLength(1);                         // 測量結果是確定的
        expect(R(s, alice[0].outcome)).toEqual(b.outcome);
      }
    }
  });

  it("寫成看得懂的乘積態", () => {
    expect(productNames([[h, 0], [-h, 0], [0, 0], [0, 0]])).toEqual(["|0⟩", "|−⟩"]);
    expect(productNames([[0, 0], [0, 0], [-h, 0], [-h, 0]])).toEqual(["|1⟩", "|+⟩"]);
    expect(productNames(C)).toBeNull();                        // 糾纏態拆不開
    expect(formatMagnitude(h)).toBe("1/√2");
    expect(formatProb(0.375)).toBe("3/8");
  });
});
