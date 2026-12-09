import { useEffect, useState } from "react";
import { useEventStream } from "../lib/stream";
import { phase } from "../lib/runView";
import { PROTOCOL_VIEWS } from "../protocols";
import { fmt, MonitorScene, PxBox, RuleSheet, S, StatTile } from "../ui";
import { actorText } from "../ui/ActorAvatar";
import { ConnDot, PausedBadge, pickProtocol, protocolIds, ProtocolSwitch, Rates, useJson } from "./common";
import { type Health, type Info, StageAside } from "./StageAside";
import { NowBox } from "./PartyPixel";
import { mailContent, screenLines, useMonitorBeats } from "./pixelBeats";

/**
 * 監控畫面 = Demo 投影畫面(Channel 的 / 與 /monitor;舊版 Stage 留在 /stage):
 * 左 Alice、中間量子通道與古典通道、右 Bob,上面是大字說明,右上是手機掃的 QR、Eve 開關、連線自檢。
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
  // 點標題切換下次要跑的協定(存在 Channel,Alice 畫面同步);run 進行中鎖住
  const ids = protocolIds(info?.protocols);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => setPicked(null), [info?.selected]);
  const chosen = picked ?? info?.selected ?? view.protocol ?? "cluster_dual_chain";
  const shown = busy ? view.protocol ?? chosen : chosen;
  const title = view.started && view.protocol === shown ? view.started.spec.display_name_zh
    : PROTOCOL_VIEWS[shown]?.name ?? S.app;

  return (
    <div className="flex h-full flex-col gap-3 p-4 pb-12">
      <header className="flex flex-wrap items-end gap-x-6 gap-y-1">
        {ids.length > 1
          ? <h1><ProtocolSwitch large ids={ids} chosen={chosen} title={title} locked={busy}
                                onPick={(id) => { setPicked(id); void pickProtocol(id); }} /></h1>
          : <h1 className="text-3xl font-bold">{title}</h1>}
        <span className="font-mono text-base text-fg-faint">{view.runId ?? S.header.idle}</span>
        {view.paused && <PausedBadge large />}
        {focus && <span className="font-pixel-zh text-xl text-state-warn">{fmt(S.control.viewing, { i: focus })}</span>}
        <span className="ml-auto text-base text-fg-faint">{S.px.monitorHint}</span>
        <ConnDot online={online} />
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_auto] gap-4">
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
      <PxBox className="grid shrink-0 grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-8 px-8 py-6">
        <div className="flex min-w-0 flex-col gap-5">
          <NowBox view={view} viewer="public" large />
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
      {/* 公開畫面看不到 control bit,所以不亮任何一列 */}
      <RuleSheet fixed open={sheet} onToggle={() => setSheet((x) => !x)}
                 protocol={shown} rules={PROTOCOL_VIEWS[shown]?.chained ?? true} />
    </div>
  );
}
