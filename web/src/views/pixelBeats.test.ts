import { describe, expect, it } from "vitest";
import publicEvents from "../lib/__fixtures__/ideal_public.json";
import { reduceAll } from "../lib/runView";
import type { LqkdEvent } from "../lib/types";
import { mailContent } from "./pixelBeats";

describe("mailContent(古典通道上看得到的公開內容)", () => {
  const view = reduceAll(publicEvents as LqkdEvent[]);
  const byKind = Object.fromEntries(view.announcements.map((a) => [a.kind, mailContent(view, a)]));

  it("鏈分配、初始 control bit、錯誤率都有內容", () => {
    expect(byKind["announce.chains"]).toContain("CCKKCKCKCKCC");
    expect(byKind["announce.initial_settings"]).toBe("s_key=1  s_check=0");
    expect(byKind["test.check_result"]).toContain("0/14");
    expect(byKind["test.key_result"]).toContain("0/4");
  });

  it("沒有公開內容的訊息回 null(不亂編)", () => {
    expect(byKind["run.ack"]).toBeNull();
    expect(byKind["verify.tag"]).toBeNull();
  });
});
