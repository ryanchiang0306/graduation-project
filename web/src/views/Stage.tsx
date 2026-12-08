import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { chainOf, phase } from "../lib/runView";
import { PROTOCOL_VIEWS } from "../protocols";
import { useEventStream } from "../lib/stream";
import { fmt, ProtocolIntro, RoundTimeline, RuleSheet, S, StatTile } from "../ui";
import { themes } from "../ui/tokens";
import { ConnDot, PausedBadge, Rates, ResultTiles, useJson } from "./common";

type Info = { eve_url?: string; run_id?: string | null };

function eveUrl(info: Info | null): string {
  const fromServer = info?.eve_url;
  if (fromServer && !fromServer.includes("0.0.0.0")) return fromServer;
  return `${window.location.origin}/eve`;
}

function Qr({ url }: { url: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    // 本機產生,不用線上 QR 服務。深色碼、淺色底,手機才掃得到
    QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M",
                           color: { dark: themes.dark["bg-base"], light: themes.dark["fg-primary"] } })
      .then(setSvg).catch(() => setSvg(""));
  }, [url]);
  return <div className="w-56 rounded-md" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** 投影畫面:只放兩條鏈的進展、錯誤率、Eve 介入;字級 1.5 倍(UI 規則 §7) */
export function Stage() {
  const { view, online } = useEventStream("public");
  const [sheet, setSheet] = useState(false);
  const info = useJson<Info>("/api/info", 5000);
  const url = eveUrl(info);
  const ph = phase(view);
  const n = view.started?.params.rounds_n ?? 0;
  const sent = view.currentRound;
  const chains = view.chainsPublic;
  const nK = chains ? [...chains].filter((c) => c === "K").length : 0;

  return (
    <div className="flex h-full flex-col gap-4 p-5 pb-12 text-xl">
      <header className="flex items-end gap-6 pb-1">
        <div className="flex flex-col">
          <h1 className="text-3xl font-bold">{view.started?.spec.display_name_zh ?? S.app}</h1>
          <span className="font-mono text-base text-fg-faint">{view.runId ?? S.header.idle}</span>
        </div>
        {view.paused && <PausedBadge large />}
        <span className="ml-auto"><ConnDot online={online} /></span>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-[1fr_auto] gap-5">
        {ph === "idle" ? (
          // 還沒開始:輪播開場,讓觀眾先懂協定在做什麼
          <div className="glass min-h-0 overflow-auto rounded-lg p-8 shadow-panel"><ProtocolIntro /></div>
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
        <aside className="glass flex w-72 flex-col items-center gap-4 self-start rounded-lg p-6 shadow-glow">
          <div className="text-center text-lg font-bold text-actor-eve">{S.stage.scan}</div>
          <Qr url={url} />
          <div className="break-all text-center font-mono text-sm text-fg-muted">{url}</div>
        </aside>
      </div>
      {/* 公開畫面看不到 control bit,所以不亮任何一列 */}
      {(view.protocol ? PROTOCOL_VIEWS[view.protocol]?.chained ?? true : true) && (
        <RuleSheet fixed open={sheet} onToggle={() => setSheet((x) => !x)} />
      )}
    </div>
  );
}
