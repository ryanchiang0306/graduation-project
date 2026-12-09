import { useEffect, useState } from "react";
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

export function Rates({ view, large = false }: { view: RunView; large?: boolean }) {
  const p = view.started?.params;
  const c = view.tests.check;
  const k = view.tests.key_sample;
  return (
    <div className="flex flex-col gap-3">
      <ErrorRateGauge large={large} label={S.test.check} rate={c?.rate ?? null} threshold={p?.threshold_check ?? null} />
      <ErrorRateGauge large={large} label={S.test.key_sample} rate={k?.rate ?? null} threshold={p?.threshold_key ?? null} />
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

