import { useCallback, useEffect, useRef, useState } from "react";
import { useEventStream } from "../lib/stream";
import { phase } from "../lib/runView";
import { PROTOCOL_VIEWS } from "../protocols";
import { fmt, MonitorScene, PxBox, RuleSheet, S, StatTile } from "../ui";
import { actorText } from "../ui/ActorAvatar";
import { ConnDot, PausedBadge, pickProtocol, protocolIds, Rates, useJson } from "./common";
import { type Health, type Info, StageAside } from "./StageAside";
import { NowBox } from "./PartyPixel";
import { mailContent, screenLines, useMonitorBeats } from "./pixelBeats";
import { DemoNext, demoPageOf, FLOW_PAGES, FlowSlide, protocolOfPage } from "./DemoFlow";

const PAGE_KEY = "lqkd-flow-page";
function loadPage(): number {
  try {
    const n = Number(sessionStorage.getItem(PAGE_KEY));
    return Number.isInteger(n) && n >= 0 && n < FLOW_PAGES.length ? n : 0;
  } catch { return 0; }
}

/**
 * 監控畫面 = Demo 投影畫面(Channel 的 / 與 /monitor;舊版 Stage 留在 /stage):
 * 左 Alice、中間量子通道與古典通道、右 Bob,上面是大字說明,右上是手機掃的 QR、Eve 開關、連線自檢。
 * 畫面依序走七步(DemoFlow):介紹、效能與安全性、總結是整頁說明(頁內有上一頁 / 下一頁),蓋住下面的監控內容;
 * 兩個 Demo 步驟才顯示監控內容。走到某個協定的頁面就把下次要跑的協定切成它。run 一開始就自動跳到對應的 Demo 步驟。
 * 只訂閱公開串流 —— 和 Eve 的手機看到的一樣,私有位元、control bit 不會出現(畫成「?」)。
 */
export function Monitor() {
  const { view, online } = useEventStream("public");
  const health = useJson<Health>("/api/health", 2000);
  const info = useJson<Info>("/api/info", 700);   // 快一點:暫停時 Alice 按上一輪/下一輪,這裡要跟上
  const [sheet, setSheet] = useState(false);
  const focus = view.paused && info?.run_id === view.runId ? info?.view_round ?? null : null;
  const beats = useMonitorBeats(view, focus);
  const a = screenLines(view, "alice");
  const b = screenLines(view, "bob");
  const n = view.started?.params.rounds_n ?? 0;
  const msgs = view.announcements.slice(-4).reverse();
  const ph = phase(view);
  const busy = ph === "transmit" || ph === "test" || ph === "post";
  // 下次要跑的協定存在 Channel(Alice 畫面同步);這裡不能手動切,由流程頁決定(見 go);run 進行中鎖住
  const ids = protocolIds(info?.protocols);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => setPicked(null), [info?.selected]);
  const chosen = picked ?? info?.selected ?? view.protocol ?? "cluster_dual_chain";
  const shown = busy ? view.protocol ?? chosen : chosen;
  const title = view.started && view.protocol === shown ? view.started.spec.display_name_zh
    : PROTOCOL_VIEWS[shown]?.name ?? S.app;

  // ---- 七步流程:目前在哪一頁(重新整理後留在同一頁)
  const [page, setPage] = useState(loadPage);
  const flow = FLOW_PAGES[page];
  const selected = info?.selected;
  const go = useCallback((to: number) => {
    const next = Math.min(FLOW_PAGES.length - 1, Math.max(0, to));
    setPage(next);
    try { sessionStorage.setItem(PAGE_KEY, String(next)); } catch { /* 不能存就不記 */ }
    // 走到某個協定的頁面(介紹、效能與安全性、Demo):把下次要跑的協定切成它,標題跟著換(run 進行中不動)
    const want = protocolOfPage(next);
    if (want && !busy && ids.includes(want) && want !== selected) { setPicked(want); void pickProtocol(want); }
  }, [busy, ids, selected]);
  // run 一開始,不管停在哪一頁都跳到那個協定的 Demo 步驟,觀眾不會錯過
  const wasBusy = useRef(busy);
  useEffect(() => {
    if (busy && !wasBusy.current) {
      const at = demoPageOf(view.protocol);
      if (at >= 0) go(at);
    }
    wasBusy.current = busy;
  }, [busy, view.protocol, go]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      // 簡報筆送的是 PageUp / PageDown
      if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); go(page + 1); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); go(page - 1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, page]);
  const onDemo = flow.demo !== undefined;
  // 停在說明頁時告訴 Channel(Alice / Bob / 手機顯示「Demo 說明進行中」)。狀態留在 Channel,到這裡改報為止;
  // 每 3 秒重報只是保險(Channel 重開時補上),不能靠它維持:背景分頁的計時器會被瀏覽器降速或凍結。
  // 這個分頁關掉時報 on:false,其他畫面不會卡住
  useEffect(() => {
    const send = (on: boolean) => void fetch("/api/briefing", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on }), keepalive: true,
    }).catch(() => null);
    send(!onDemo);
    const t = window.setInterval(() => send(!onDemo), 3000);
    const onShow = () => { if (!document.hidden) send(!onDemo); };
    const onHide = () => { if (!onDemo) send(false); };
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("pageshow", onShow);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("pageshow", onShow);
    };
  }, [onDemo]);

  return (
    <div className="flex h-full flex-col gap-3 p-4 pb-12">
      <header className="flex flex-wrap items-end gap-x-6 gap-y-1">
        {/* 標題只顯示目前的協定,不能點:協定跟著流程頁切換(go) */}
        <h1 className="text-3xl font-bold">{title}</h1>
        <span className="font-mono text-base text-fg-faint">{view.runId ?? S.header.idle}</span>
        {view.paused && <PausedBadge large />}
        {focus && <span className="font-pixel-zh text-xl text-state-warn">{fmt(S.control.viewing, { i: focus })}</span>}
        <span className="ml-auto text-base text-fg-faint">{S.px.monitorHint}</span>
        <ConnDot online={online} />
      </header>
      {!onDemo && <FlowSlide page={page} onGo={go} />}
      {/* Demo 頁:這個協定的 run 跑完(出金鑰或中止)才淡出小小的下一頁 */}
      {onDemo && (ph === "done" || ph === "aborted") && view.protocol === flow.demo && page < FLOW_PAGES.length - 1
        && <DemoNext onNext={() => go(page + 1)} />}

      <div className={onDemo ? "grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_auto] gap-4" : "hidden"}>
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
      <PxBox className="grid shrink-0 grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-8 px-8 py-6">
        <div className="flex min-w-0 flex-col gap-5">
          <NowBox view={view} viewer="public" large chained={PROTOCOL_VIEWS[shown]?.chained ?? true} />
          <div className="grid grid-cols-3 gap-3">
            <StatTile big label={S.px.progress} value={n ? `${view.currentRound} / ${n}` : "—"} />
            <StatTile big label={S.tap.mark} value={fmt(S.stage.eveCount, { n: view.eveRounds })}
                      tone={view.eveRounds ? "danger" : "default"} />
            <StatTile big label={S.result.title}
                      value={ph === "done" ? (view.keyFinal?.matched ? S.result.matched : S.result.mismatched)
                        : ph === "aborted" ? S.result.aborted : "—"}
                      tone={ph === "done" ? "ok" : ph === "aborted" ? "danger" : "default"} />
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Rates view={view} large />
          <div className="flex flex-col gap-1.5">
            <span className="text-base text-fg-muted">{S.px.recent}</span>
            {msgs.length === 0 && <span className="font-pixel-zh text-lg text-fg-faint">{S.px.noMsg}</span>}
            {msgs.map((m, i) => (
              <div key={view.announcements.length - i} className={`flex items-baseline gap-2 font-pixel-zh text-lg ${i ? "opacity-60" : ""}`}>
                <span className={`shrink-0 whitespace-nowrap ${actorText(m.actor)}`}>{m.actor === "alice" ? "Alice → Bob" : m.actor === "bob" ? "Bob → Alice" : S.role.system}</span>
                <span className="shrink-0">{m.summary}</span>
                {mailContent(view, m) && <span className="truncate font-mono text-base text-accent">{mailContent(view, m)}</span>}
              </div>
            ))}
          </div>
        </div>
      </PxBox>
      <PxBox className="min-h-0 flex-1 overflow-hidden">
        <MonitorScene alice={beats.alice} bob={beats.bob} channel={beats.channel} mail={beats.mail}
                      aliceLines={a.lines} bobLines={b.lines} tone={a.tone} eveOn={health?.eve_enabled ?? true} />
      </PxBox>
      </div>
      <StageAside info={info} health={health} busy={busy} compact />
      </div>
      {/* 底部上拉:編碼表、鏈式規則、安全性與效率。公開畫面看不到 control bit,所以不亮任何一列 */}
      <RuleSheet fixed open={sheet} onToggle={() => setSheet((x) => !x)}
                 protocol={shown} rules={PROTOCOL_VIEWS[shown]?.chained ?? true} />
    </div>
  );
}
