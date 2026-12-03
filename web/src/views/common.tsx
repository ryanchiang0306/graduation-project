import { useEffect, useState } from "react";
import { phase, type RunView } from "../lib/runView";
import { ErrorRateGauge, S, StatTile } from "../ui";

export function useJson<T>(url: string, everyMs = 0): T | null {
  const [data, setData] = useState<T | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => fetch(url).then((r) => r.ok ? r.json() : null).then((d) => { if (alive) setData(d); })
      .catch(() => { /* 伺服器暫時連不到 */ });
    load();
    const t = everyMs ? window.setInterval(load, everyMs) : undefined;
    return () => { alive = false; window.clearInterval(t); };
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
