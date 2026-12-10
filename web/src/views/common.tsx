import { useEffect, useRef, useState } from "react";
import { phase, type RunView } from "../lib/runView";
import { PROTOCOL_VIEWS } from "../protocols";
import { ErrorRateGauge, S, StatTile } from "../ui";

export function useJson<T>(url: string, everyMs = 0): T | null {
  const [data, setData] = useState<T | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => fetch(url).then((r) => r.ok ? r.json() : null).then((d) => { if (alive) setData(d); })
      .catch(() => { /* 伺服器暫時連不到 */ });
    load();
    // 分頁在背景時不輪詢(沒人看);切回來馬上補抓一次
    const t = everyMs ? window.setInterval(() => { if (!document.hidden) load(); }, everyMs) : undefined;
    const onShow = () => { if (everyMs && !document.hidden) load(); };
    document.addEventListener("visibilitychange", onShow);
    return () => { alive = false; window.clearInterval(t); document.removeEventListener("visibilitychange", onShow); };
  }, [url, everyMs]);
  return data;
}

/** protocol:目前畫面顯示的協定(沒給就用這次 run 的);不抽樣 KEY 回合的協定(案例表)只畫 CHECK 一條 */
export function Rates({ view, large = false, compact = false, protocol }: { view: RunView; large?: boolean; compact?: boolean; protocol?: string | null }) {
  const p = view.started?.params;
  const c = view.tests.check;
  const k = view.tests.key_sample;
  const sampling = PROTOCOL_VIEWS[protocol ?? view.protocol ?? ""]?.keySampling !== false;
  return (
    <div className={`flex flex-col ${compact ? "gap-2" : "gap-3"}`}>
      <ErrorRateGauge large={large} compact={compact} label={S.test.check} rate={c?.rate ?? null} threshold={p?.threshold_check ?? null} />
      {sampling && <ErrorRateGauge large={large} compact={compact} label={S.test.key_sample} rate={k?.rate ?? null} threshold={p?.threshold_key ?? null} />}
    </div>
  );
}

export function ResultTiles({ view, big = false }: { view: RunView; big?: boolean }) {
  const ph = phase(view);
  if (ph === "aborted" && view.aborted) {
    return <StatTile big={big} tone="danger" label={S.result.aborted} value={S.abort[view.aborted.reason] ?? view.aborted.reason} />;
  }
  if (ph === "done" && view.keyFinal) {
    return (
      <div className="grid grid-cols-2 gap-2">
        <StatTile big={big} tone={view.keyFinal.matched ? "ok" : "danger"} label={S.result.title}
                  value={view.keyFinal.matched ? S.result.matched : S.result.mismatched} />
        <StatTile big={big} label={S.result.length} value={view.keyFinal.length} />
      </div>
    );
  }
  return null;
}

export function ConnDot({ online }: { online: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1 text-sm ${online ? "text-state-ok" : "text-state-danger"}`}>
      <span aria-hidden>●</span>{online ? S.conn.online : S.conn.offline}
    </span>
  );
}

/** Alice 暫停傳輸中(所有畫面都看得到,事件 run.pace) */
export function PausedBadge({ large = false }: { large?: boolean }) {
  return (
    <span role="status" className={`anim-waiting inline-flex items-center gap-1.5 rounded-full border border-state-warn bg-state-warn/15 px-3 py-0.5 font-bold text-state-warn ${large ? "text-xl" : "text-base"}`}>
      <span aria-hidden>❚❚</span>{S.control.paused}
    </span>
  );
}

/** 切換下次要跑的協定。Alice 程式與 Channel 都有 POST /api/protocol(Alice 的會轉給 Channel) */
export async function pickProtocol(id: string): Promise<boolean> {
  const r = await fetch("/api/protocol", { method: "POST", headers: { "Content-Type": "application/json" },
                                           body: JSON.stringify({ protocol: id }) }).catch(() => null);
  return !!r?.ok;
}

/** 依顯示名稱排序(協定 A 在前),只留前端有畫面的協定 */
export function protocolIds(ids: string[] | undefined): string[] {
  // 依 PROTOCOL_VIEWS 登記順序(協定 A 在前)
  const want = new Set(ids ?? []);
  return Object.keys(PROTOCOL_VIEWS).filter((id) => want.has(id));
}

/**
 * 「說明進行中...」:任一台 Demo 畫面按 D,所有畫面(監控、Alice、Bob、Stage、手機 Eve)一起被蓋住,再按一次一起收起來。
 * 狀態存在 Channel(POST /api/briefing;Alice / Bob 程式會轉送)。url 是讀狀態的地方:
 * Alice / Bob 程式用 /api/status、Channel 用 /api/info,兩邊都帶 briefing。
 * keys:這台有鍵盤,接 D 鍵;手機沒有鍵盤,改給一顆「先關掉」只收自己這台。純畫面狀態,不影響協定。
 */
export function BriefingOverlay({ url, keys = false }: { url: string; keys?: boolean }) {
  const [on, setOn] = useState(false);
  const [closed, setClosed] = useState(false);
  const hold = useRef(0);   // 剛按過 D:短時間內不讓輪詢到的舊值蓋回去
  // 自己輪詢,分頁在背景也照抓(useJson 在背景會停):切回這個分頁時狀態已經是對的
  useEffect(() => {
    let alive = true;
    const load = () => fetch(url, { cache: "no-store" }).then((r) => r.ok ? r.json() : null)
      .then((d) => { if (alive && d && Date.now() > hold.current) setOn(d.briefing === true); })
      .catch(() => { /* 暫時連不到:維持原狀 */ });
    load();
    const t = window.setInterval(load, 1000);
    document.addEventListener("visibilitychange", load);
    return () => { alive = false; window.clearInterval(t); document.removeEventListener("visibilitychange", load); };
  }, [url]);
  useEffect(() => { if (!on) setClosed(false); }, [on]);   // 下一次說明重新蓋上
  useEffect(() => {
    if (!keys) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "d" && e.key !== "D") return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      e.preventDefault();
      const next = !on;
      hold.current = Date.now() + 1500;
      setOn(next);   // 這台先變,其他台下一次輪詢(1 秒內)跟上
      void fetch("/api/briefing", { method: "POST", headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ on: next }) }).catch(() => null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keys, on]);
  if (!on || closed) return null;
  return (
    <div role="status" aria-live="polite"
         className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-bg-base p-6 text-center">
      <div className="anim-waiting font-display text-[4.875rem] font-bold leading-tight text-gradient">{S.briefing.cover}</div>
      {keys
        ? <div className="fixed bottom-3 right-4 text-sm text-fg-faint opacity-60">{S.briefing.coverHint}</div>
        : (
          <button type="button" onClick={() => setClosed(true)}
                  className="fixed bottom-3 right-4 rounded-full px-3 py-1 text-sm text-fg-faint opacity-60 hover:opacity-100">
            {S.briefing.dismiss}
          </button>
        )}
    </div>
  );
}
