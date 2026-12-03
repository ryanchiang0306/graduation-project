import { useEffect, useRef, useState } from "react";
import { emptyView, reduce, type RunView } from "./runView";
import type { LqkdEvent } from "./types";

export function wsUrl(path: string): string {
  const proto = window.location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${window.location.host}${path}`;
}

/**
 * 訂閱事件串流。斷線自動重連,帶 run_id + from_seq 補發(契約 §5)。
 * stream.reset → 清空畫面,不混接不同 run。
 */
export function useEventStream(stream: "public" | "alice" | "bob"): { view: RunView; online: boolean } {
  const [view, setView] = useState<RunView>(emptyView);
  const [online, setOnline] = useState(false);
  const cursor = useRef<{ runId: string | null; seq: number }>({ runId: null, seq: 0 });

  useEffect(() => {
    let ws: WebSocket | null = null;
    let stopped = false;
    let retry = 0;
    let timer: number | undefined;

    const open = () => {
      const { runId, seq } = cursor.current;
      const q = new URLSearchParams({ stream, from_seq: String(seq) });
      if (runId) q.set("run_id", runId);
      ws = new WebSocket(wsUrl(`/ws/events?${q}`));
      ws.onopen = () => { retry = 0; setOnline(true); };
      ws.onmessage = (m) => {
        const msg = JSON.parse(m.data as string);
        if (msg.type === "stream.reset") {
          cursor.current = { runId: msg.run_id ?? null, seq: 0 };
          setView({ ...emptyView(), runId: msg.run_id ?? null });
          return;
        }
        const e = msg as LqkdEvent;
        if (e.run_id === cursor.current.runId && e.seq <= cursor.current.seq) return;   // 重複
        cursor.current = { runId: e.run_id, seq: e.seq };
        setView((v) => reduce(v, e));
      };
      ws.onclose = () => {
        setOnline(false);
        if (stopped) return;
        retry = Math.min(retry + 1, 5);
        timer = window.setTimeout(open, 300 * retry);
      };
    };
    open();
    return () => { stopped = true; window.clearTimeout(timer); ws?.close(); };
  }, [stream]);

  return { view, online };
}
