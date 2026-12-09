import { useEventStream } from "../lib/stream";
import { phase } from "../lib/runView";
import { PROTOCOL_VIEWS } from "../protocols";
import { fmt, MonitorScene, PxBox, S, StatTile } from "../ui";
import { actorText } from "../ui/ActorAvatar";
import { ConnDot, PausedBadge, Rates, useJson } from "./common";
import { NowBox } from "./PartyPixel";
import { screenLines, useMonitorBeats } from "./pixelBeats";

type Health = { eve_enabled: boolean };
type Info = { selected?: string | null };

/**
 * 監控畫面(Channel 的 /monitor):左 Alice、中間量子通道與古典通道、右 Bob,上面是大字說明。
 * 只訂閱公開串流 —— 和 Stage、Eve 的手機看到的一樣,私有位元、control bit 不會出現(畫成「?」)。
 */
export function Monitor() {
  const { view, online } = useEventStream("public");
  const health = useJson<Health>("/api/health", 3000);
  const info = useJson<Info>("/api/info", 3000);
  const beats = useMonitorBeats(view);
  const a = screenLines(view, "alice");
  const b = screenLines(view, "bob");
  const n = view.started?.params.rounds_n ?? 0;
  const title = view.started?.spec.display_name_zh ?? PROTOCOL_VIEWS[info?.selected ?? "cluster_dual_chain"]?.name ?? S.app;
  const msgs = view.announcements.slice(-4).reverse();
  const ph = phase(view);

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <header className="flex flex-wrap items-end gap-x-6 gap-y-1">
        <h1 className="font-pixel-zh text-2xl">{S.px.monitor} · {title}</h1>
        <span className="font-mono text-base text-fg-faint">{view.runId ?? S.header.idle}</span>
        {view.paused && <PausedBadge large />}
        <span className="ml-auto text-base text-fg-faint">{S.px.monitorHint}</span>
        <ConnDot online={online} />
      </header>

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
                <span className={actorText(m.actor)}>{m.actor === "alice" ? "Alice → Bob" : m.actor === "bob" ? "Bob → Alice" : S.role.system}</span>
                <span className="truncate">{m.summary}</span>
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
  );
}
