import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { chainOf, phase } from "../lib/runView";
import { PROTOCOL_VIEWS } from "../protocols";
import { useEventStream } from "../lib/stream";
import { fmt, IntroDeck, type PartyLinks, RoundTimeline, RuleSheet, S, StatTile } from "../ui";
import { themes } from "../ui/tokens";
import { ConnDot, PausedBadge, pickProtocol, protocolIds, ProtocolSwitch, Rates, ResultTiles, useJson } from "./common";

type Health = { alice: boolean; bob: boolean; substrate: boolean; phones: number; eve_enabled: boolean };

/** 開場自檢:三條連線 + 手機數。全綠才開始(對應 demo 腳本的檢查表) */
function HealthLights({ h }: { h: Health | null }) {
  const items: [string, boolean | null][] = [
    [S.stage.hSubstrate, h ? h.substrate : null],
    [S.stage.hAlice, h ? h.alice : null],
    [S.stage.hBob, h ? h.bob : null],
  ];
  const allOk = !!h && h.substrate && h.alice && h.bob;
  return (
    <div className="flex w-full flex-col gap-1.5 text-base">
      <div className="text-sm text-fg-muted">{S.stage.health}</div>
      {items.map(([label, ok]) => (
        <div key={label} className="flex items-center gap-2">
          <span aria-hidden className={ok ? "text-state-ok" : "text-state-danger"}>●</span>
          <span>{label}</span>
          <span className={`ml-auto text-sm ${ok ? "text-state-ok" : "text-state-danger"}`}>{ok ? S.conn.online : S.conn.offline}</span>
        </div>
      ))}
      <div className="flex items-center gap-2">
        <span aria-hidden className="text-actor-eve">●</span>
        <span>{fmt(S.stage.hPhones, { n: h?.phones ?? 0 })}</span>
      </div>
      <div className={`mt-1 text-center text-sm font-bold ${allOk ? "text-state-ok" : "text-state-danger"}`}>
        {allOk ? S.stage.hAllOk : S.stage.hBad}
      </div>
    </div>
  );
}

/** Eve 開/關:跑大樣本拿金鑰前關掉,每輪不用等手機 */
function EveSwitch({ enabled }: { enabled: boolean | null }) {
  const [mine, setMine] = useState<boolean | null>(null);
  useEffect(() => setMine(null), [enabled]);
  const on = mine ?? enabled ?? true;
  const flip = async () => {
    setMine(!on);
    await fetch("/api/eve", { method: "POST", headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ enabled: !on }) }).catch(() => setMine(null));
  };
  return (
    <button type="button" aria-pressed={on} title={S.stage.eveToggle} onClick={() => void flip()}
            className={`w-full rounded-full border px-4 py-2 text-base font-bold ${
              on ? "border-actor-eve bg-actor-eve/15 text-actor-eve" : "border-line text-fg-muted"}`}>
      {on ? S.stage.eveOn : S.stage.eveOff}
    </button>
  );
}

type Info = { eve_url?: string; run_id?: string | null; protocols?: string[]; selected?: string | null };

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
  // 開場簡報翻到最後一頁,QR code 才滑出來;Demo 開始後一直顯示
  const [deckEnd, setDeckEnd] = useState(false);
  const info = useJson<Info>("/api/info", 2000);
  const health = useJson<Health>("/api/health", 2000);
  const url = eveUrl(info);
  const ph = phase(view);
  // 點標題切換下次要跑的協定(存在 Channel,Alice 畫面同步);run 進行中鎖住
  const ids = protocolIds(info?.protocols);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => setPicked(null), [info?.selected]);
  const chosen = picked ?? info?.selected ?? view.protocol ?? "cluster_dual_chain";
  const busy = ph === "transmit" || ph === "test" || ph === "post";
  // 「回到簡報」:只換這台畫面顯示的東西,不影響 run(傳到一半按也可以)。
  // 記下是在哪一個 run 按的;下一個 run 開始(runId 換掉)就自動回到 Demo 畫面
  const [deckFor, setDeckFor] = useState<string | null>(null);
  const deck = ph === "idle" || (deckFor !== null && deckFor === view.runId);
  const shown = busy ? view.protocol ?? chosen : chosen;
  const title = view.started && view.protocol === shown ? view.started.spec.display_name_zh
    : PROTOCOL_VIEWS[shown]?.name ?? S.app;
  const n = view.started?.params.rounds_n ?? 0;
  const sent = view.currentRound;
  const chains = view.chainsPublic;
  const nK = chains ? [...chains].filter((c) => c === "K").length : 0;
  // 簡報上點協定標籤:新分頁開 Alice / Bob 畫面(連結本身由簡報用 <a target="_blank"> 開),
  // 同時把下次要跑的協定切到那一個。埠號用預設的 ALICE_PORT 8001、BOB_PORT 8002
  const party: PartyLinks = {
    href: (who) => `${window.location.protocol}//${window.location.hostname}:${who === "alice" ? 8001 : 8002}/`,
    pick: (id) => { if (!busy) { setPicked(id); void pickProtocol(id); } },
  };

  return (
    <div className="flex h-full flex-col gap-4 p-5 pb-12 text-xl">
      {/* 簡報播放時不需要這排標題(簡報有自己的片頭、協定切換在簡報左上角的標籤);Demo 開始後才出現 */}
      {!deck && (
      <header className="flex items-end gap-6 pb-1">
        <div className="flex flex-col">
          {ids.length > 1
            ? <h1><ProtocolSwitch large ids={ids} chosen={chosen} title={title} locked={busy}
                                  onPick={(id) => { setPicked(id); void pickProtocol(id); }} /></h1>
            : <h1 className="text-3xl font-bold">{title}</h1>}
          <span className="font-mono text-base text-fg-faint">{view.runId ?? S.header.idle}</span>
        </div>
        {view.paused && <PausedBadge large />}
        <button type="button" title={S.stage.backToDeckHint} onClick={() => { setDeckEnd(false); setDeckFor(view.runId); }}
                className="ml-auto whitespace-nowrap rounded-full border border-accent/60 px-4 py-1 text-base text-accent hover:bg-accent/10">
          {S.stage.backToDeck}
        </button>
        <a href="/monitor" target="_blank" rel="noreferrer"
           className="whitespace-nowrap rounded-full border border-accent/60 px-4 py-1 text-base text-accent hover:bg-accent/10">
          {S.px.openMonitor}
        </a>
        <span><ConnDot online={online} /></span>
      </header>
      )}
      <div className="grid min-h-0 flex-1 grid-cols-[1fr_auto] gap-5">
        {deck ? (
          // 還沒開始(或按了「回到簡報」):開場簡報(一按換一頁),講完再開始 Demo
          <div className="glass min-h-0 rounded-lg p-8 shadow-panel"><IntroDeck onEnd={setDeckEnd} party={party} qr={<>
            <div className="text-center text-lg font-bold text-actor-eve">{S.stage.scan}</div>
            <Qr url={url} />
            <div className="break-all text-center font-mono text-sm text-fg-muted">{url}</div>
          </>} /></div>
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
        {(!deck || deckEnd) && (
        <aside className={`glass relative flex w-72 flex-col items-center gap-4 self-start rounded-lg p-6 shadow-glow ${
          deck ? "deck-qr-in" : ""}`}>
          {deck && <span aria-hidden className="deck-glow pointer-events-none absolute -inset-1 rounded-lg border-2 border-actor-eve shadow-glow" />}
          <div className="text-center text-lg font-bold text-actor-eve">{S.stage.scan}</div>
          <Qr url={url} />
          <div className="break-all text-center font-mono text-sm text-fg-muted">{url}</div>
          <EveSwitch enabled={health?.eve_enabled ?? null} />
          {!busy && <HealthLights h={health} />}
        </aside>
        )}
      </div>
      {/* 公開畫面看不到 control bit,所以不亮任何一列 */}
      {(PROTOCOL_VIEWS[shown]?.chained ?? true) && (
        <RuleSheet fixed open={sheet} onToggle={() => setSheet((x) => !x)} />
      )}
    </div>
  );
}
