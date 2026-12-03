import { describe, expect, it } from "vitest";
import idealBob from "./__fixtures__/ideal_bob.json";
import idealPublic from "./__fixtures__/ideal_public.json";
import interceptPublic from "./__fixtures__/intercept_public.json";
import { chainOf, phase, reduce, reduceAll, emptyView } from "./runView";
import type { LqkdEvent } from "./types";

const pub = idealPublic as unknown as LqkdEvent[];
const bob = idealBob as unknown as LqkdEvent[];
const eve = interceptPublic as unknown as LqkdEvent[];

describe("runView(由 tools/make_web_fixtures.py 產生的真實串流)", () => {
  it("公開串流:公布前看不到鏈別,公布後才有", () => {
    const idx = pub.findIndex((e) => e.event === "announce.published" && typeof e.data.extra.chains === "string");
    expect(idx).toBeGreaterThan(0);
    const before = reduceAll(pub.slice(0, idx));
    expect(before.rounds.every((r) => chainOf(r, "public") === null)).toBe(true);
    const after = reduceAll(pub);
    expect(after.rounds.every((r) => chainOf(r, "public") !== null)).toBe(true);
  });

  it("公開串流不含任何私有欄位", () => {
    const v = reduceAll(pub);
    for (const r of v.rounds) {
      for (const s of [r.alice, r.bob]) {
        expect(s?.chain ?? null).toBeNull();
        expect(s?.control_bit ?? null).toBeNull();
        expect(s?.bits ?? null).toBeNull();
        expect(s?.outcome ?? null).toBeNull();
      }
    }
  });

  it("Bob 私有串流:傳輸期間就知道自己的鏈別與 control bit", () => {
    const v = reduceAll(bob);
    const n = v.started!.params.rounds_n;
    expect(v.rounds).toHaveLength(n);
    expect(v.rounds.every((r) => r.bob?.chain === "KEY" || r.bob?.chain === "CHECK")).toBe(true);
    expect(v.rounds.every((r) => r.bob?.control_bit === 0 || r.bob?.control_bit === 1)).toBe(true);
    expect(v.currentRound).toBe(n);
  });

  it("Eve 全程攔截 → CHECK 超標、中止", () => {
    const v = reduceAll(eve);
    expect(v.eveRounds).toBe(v.started!.params.rounds_n);
    expect(v.tests.check?.passed).toBe(false);
    expect(phase(v)).toBe("aborted");
    expect(v.aborted?.reason).toBe("check_threshold_exceeded");
  });

  it("換 run 會清空畫面,不混接", () => {
    const v1 = reduceAll(pub);
    const other = { ...pub[0], run_id: "r-20261203T000000Z-000000", seq: 1 } as LqkdEvent;
    const v2 = reduce(v1, other);
    expect(v2.runId).toBe(other.run_id);
    expect(v2.log.length).toBeLessThanOrEqual(1);
    expect(v2.rounds).toHaveLength(other.event === "run.started" ? other.data.params.rounds_n : 0);
    expect(emptyView().rounds).toHaveLength(0);
  });
});

describe("run.pace(暫停 / 繼續)", () => {
  const pace = (seq: number, kind: string, extra: Record<string, unknown>): LqkdEvent => ({
    v: 1, seq, run_id: "r-test", protocol: "cluster_dual_chain", event: "announce.published", round: null,
    actor: "alice", ts_ns: "0", data: { kind, summary: kind, extra },
  }) as LqkdEvent;

  it("暫停 → paused;繼續或傳輸結束 → 不再暫停", () => {
    let v = reduce(emptyView(), pace(1, "run.pace", { paused: true }));
    expect(v.paused).toBe(true);
    v = reduce(v, pace(2, "run.pace", { paused: false }));
    expect(v.paused).toBe(false);
    v = reduce(v, pace(3, "run.pace", { paused: true }));
    v = reduce(v, pace(4, "transmission.complete", {}));
    expect(v.paused).toBe(false);
  });
});

describe("封包內容(打開封包用)", () => {
  it("公開串流每一輪都記下封包:只有 handle、閘與 ρ_public,沒有任何振幅欄位", () => {
    const v = reduceAll(pub);
    for (const r of v.rounds) {
      expect(r.packet).not.toBeNull();
      expect(r.packet!.handles.length).toBeGreaterThan(0);
      expect(r.publicRho).not.toBeNull();
      expect(Object.keys(r.packet!).sort()).toEqual(["gates", "handles"]);
    }
  });
});
