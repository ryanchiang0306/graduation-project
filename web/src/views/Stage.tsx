import { useEffect, useState } from "react";
import { chainOf, phase } from "../lib/runView";
import { PROTOCOL_VIEWS } from "../protocols";
import { useEventStream } from "../lib/stream";
import { fmt, RoundTimeline, RuleSheet, S, StatTile } from "../ui";
import { type Health, type Info, StageAside } from "./StageAside";
import { ConnDot, PausedBadge, pickProtocol, protocolIds, ProtocolSwitch, Rates, ResultTiles, useJson } from "./common";

/** 投影畫面:只放兩條鏈的進展、錯誤率、Eve 介入;字級 1.5 倍(UI 規則 §7) */
export function Stage() {
  const { view, online } = useEventStream("public");
  const [sheet, setSheet] = useState(false);
  const info = useJson<Info>("/api/info", 2000);
  const health = useJson<Health>("/api/health", 2000);
  const ph = phase(view);
  // 點標題切換下次要跑的協定(存在 Channel,Alice 畫面同步);run 進行中鎖住
  const ids = protocolIds(info?.protocols);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => setPicked(null), [info?.selected]);
  const chosen = picked ?? info?.selected ?? view.protocol ?? "cluster_dual_chain";
  const busy = ph === "transmit" || ph === "test" || ph === "post";
  const shown = busy ? view.protocol ?? chosen : chosen;
  const title = view.started && view.protocol === shown ? view.started.spec.display_name_zh
    : PROTOCOL_VIEWS[shown]?.name ?? S.app;
  const n = view.started?.params.rounds_n ?? 0;
  const sent = view.currentRound;
  const chains = view.chainsPublic;
  const nK = chains ? [...chains].filter((c) => c === "K").length : 0;
  return (
    <div className="flex h-full flex-col gap-4 p-5 pb-12 text-xl">
      <header className="flex items-end gap-6 pb-1">
        <div className="flex flex-col">
          {ids.length > 1
            ? <h1><ProtocolSwitch large ids={ids} chosen={chosen} title={title} locked={busy}
                                  onPick={(id) => { setPicked(id); void pickProtocol(id); }} /></h1>
            : <h1 className="text-3xl font-bold">{title}</h1>}
          <span className="font-mono text-base text-fg-faint">{view.runId ?? S.header.idle}</span>
        </div>
        {view.paused && <PausedBadge large />}
        <a href="/monitor"
           className="whitespace-nowrap rounded-full border border-accent/60 px-4 py-1 text-base text-accent hover:bg-accent/10">
          {S.px.openMonitor}
        </a>
        <span><ConnDot online={online} /></span>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-[1fr_auto] gap-5">
        {ph === "idle" ? (
          // 還沒開始:等 Alice 按開始(開場簡報是另一個獨立頁面,不在這裡)
          <div className="glass flex min-h-0 flex-col items-center justify-center gap-4 rounded-lg p-8 shadow-panel">
            <div className="anim-waiting text-3xl font-bold text-fg-muted">{S.header.idle}</div>
          </div>
        ) : (
        <div className="flex min-h-0 flex-col gap-4">
          {(ph === "done" || ph === "aborted") && <ResultTiles view={view} big />}
          <div className="grid grid-cols-3 gap-3">
            <StatTile big label={S.stage.progress} value={n ? `${sent} / ${n}` : "—"} />
            <StatTile big label={S.tap.mark} value={fmt(S.stage.eveCount, { n: view.eveRounds })}
                      tone={view.eveRounds ? "danger" : "default"} />
            <StatTile big label={`${S.chain.KEY} / ${S.chain.CHECK}`}
                      value={chains ? `${nK} / ${chains.length - nK}` : "—"} />
          </div>
          <div className="glass flex min-h-0 flex-1 flex-col gap-3 overflow-auto rounded-lg p-6 shadow-panel">
            <div className="text-lg text-fg-muted">{S.panel.timeline}</div>
            {!chains && n > 0 && <div className="text-lg text-fg-muted">{S.stage.chainsHidden}</div>}
            <RoundTimeline large={n <= 256} rounds={view.rounds} current={sent} chainOf={(r) => chainOf(r, "public")} />
          </div>
          <div className="glass rounded-lg p-6 shadow-panel"><Rates view={view} large /></div>
        </div>
        )}
        <StageAside info={info} health={health} busy={busy} />
      </div>
      {/* 公開畫面看不到 control bit,所以不亮任何一列 */}
      <RuleSheet fixed open={sheet} onToggle={() => setSheet((x) => !x)}
                 protocol={shown} rules={PROTOCOL_VIEWS[shown]?.chained ?? true} />
    </div>
  );
}
