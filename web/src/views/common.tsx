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
  return (ids ?? []).filter((id) => id in PROTOCOL_VIEWS)
    .sort((x, y) => PROTOCOL_VIEWS[x].name.localeCompare(PROTOCOL_VIEWS[y].name));
}

/** 畫面上方的協定名稱:點下去選下次要跑的協定(執行中鎖住;Bob 自動跟著 Alice 跑的協定) */
export function ProtocolSwitch({ ids, chosen, title, locked, onPick, large = false }: {
  ids: string[]; chosen: string; title: string; locked: boolean; onPick: (id: string) => void; large?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  useEffect(() => { if (locked) setOpen(false); }, [locked]);
  return (
    <div ref={box} className="relative">
      <button type="button" aria-haspopup="listbox" aria-expanded={open} disabled={locked}
              title={locked ? S.header.switchLocked : S.header.switchHint}
              className={`group flex items-center gap-2 rounded-md px-1 text-left font-bold ${large ? "text-3xl" : "text-xl"} hover:text-accent disabled:cursor-default disabled:hover:text-fg-primary`}
              onClick={() => setOpen((x) => !x)}>
        {title}
        {!locked && <span aria-hidden className="text-base text-fg-faint group-hover:text-accent">▾</span>}
      </button>
      {open && (
        <ul role="listbox" aria-label={S.header.switchTitle}
            className="absolute left-0 top-full z-30 mt-1 flex min-w-72 flex-col gap-1 rounded-lg border border-line bg-bg-base p-1.5 shadow-panel">
          {ids.map((id) => (
            <li key={id} role="option" aria-selected={id === chosen}>
              <button type="button"
                      className={`w-full rounded-md px-3 py-2 text-left ${large ? "text-xl" : "text-base"} ${id === chosen ? "bg-accent/15 font-bold text-accent" : "hover:bg-bg-raised"}`}
                      onClick={() => { onPick(id); setOpen(false); }}>
                {PROTOCOL_VIEWS[id]?.name ?? id}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

