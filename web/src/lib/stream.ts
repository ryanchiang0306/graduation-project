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
 *
 * 一幀最多更新一次畫面(最多每秒 60 次):收到的事件先排隊,下一個 animation frame 一次套用(順序不變)。
 * 「快」速度一秒幾十則事件,逐則 setState 會讓整個儀表板(含 1024 格時間軸)每則都重畫一次。
 * 分頁在背景時瀏覽器不跑 animation frame,事件就先存著,切回來一次補上。
 */
export function useEventStream(want: "public" | "alice" | "bob" | "teach"): { view: RunView; online: boolean; teach: boolean } {
  const [view, setView] = useState<RunView>(emptyView);
  // teach(雙方完整事件)只准 Channel 本機連;被拒(4403)就改訂公開串流,不再重試 teach
  const [stream, setStream] = useState(want);
  useEffect(() => setStream(want), [want]);
  const [online, setOnline] = useState(false);
  const cursor = useRef<{ runId: string | null; seq: number }>({ runId: null, seq: 0 });

  useEffect(() => {
    // 換串流(teach 被拒改 public):各串流的 seq 各自編號,從頭補發
    cursor.current = { runId: null, seq: 0 };
    let ws: WebSocket | null = null;
    let stopped = false;
    let retry = 0;
    let timer: number | undefined;
    // 待套用的事件;{ reset } 代表 stream.reset(要清空畫面)
    let pending: (LqkdEvent | { reset: string | null })[] = [];
    let frame = 0;
    let last = 0;
    const flush = (now: number) => {
      // 高刷新率螢幕每秒 120–240 幀,資料更新不需要那麼密:距上次不到一幀(60 fps)就等下一幀
      if (now - last < 1000 / 60 - 1) { frame = window.requestAnimationFrame(flush); return; }
      last = now;
      frame = 0;
      const batch = pending;
      pending = [];
      setView((v0) => batch.reduce<RunView>(
        (v, x) => ("reset" in x ? { ...emptyView(), runId: x.reset } : reduce(v, x)), v0));
    };
    const enqueue = (x: LqkdEvent | { reset: string | null }) => {
      pending.push(x);
      if (!frame) frame = window.requestAnimationFrame(flush);
    };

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
          pending = [];   // 舊 run 還沒畫的事件不用畫了
          enqueue({ reset: msg.run_id ?? null });
          return;
        }
        const e = msg as LqkdEvent;
        if (e.run_id === cursor.current.runId && e.seq <= cursor.current.seq) return;   // 重複
        cursor.current = { runId: e.run_id, seq: e.seq };
        enqueue(e);
      };
      ws.onclose = (ev) => {
        setOnline(false);
        if (stopped) return;
        if (stream === "teach" && (ev.code === 4403 || ev.code === 4404)) { setStream("public"); return; }
        retry = Math.min(retry + 1, 5);
        timer = window.setTimeout(open, 300 * retry);
      };
    };
    open();
    return () => { stopped = true; window.clearTimeout(timer); window.cancelAnimationFrame(frame); ws?.close(); };
  }, [stream]);

  return { view, online, teach: stream === "teach" };
}
