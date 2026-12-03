import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canonicalMessage, sign } from "./mac";

// 與 Python(core/channel/mac.py)共用同一份測試向量,確保序列化位元級一致
const vectors = JSON.parse(readFileSync(new URL("../../../tests/vectors/mac_vectors.json", import.meta.url), "utf-8")) as {
  key: string; message: Record<string, unknown>; canonical: string; mac: string;
}[];

describe("契約 §3.2 MAC 測試向量", () => {
  it.each(vectors.map((v, i) => [i, v] as const))("向量 %i", async (_, v) => {
    expect(canonicalMessage(v.message)).toBe(v.canonical);
    expect(await sign(v.message, v.key)).toBe(v.mac);
  });

  it("拒絕 float", () => {
    expect(() => canonicalMessage({ x: 0.5 })).toThrow();
  });
});
