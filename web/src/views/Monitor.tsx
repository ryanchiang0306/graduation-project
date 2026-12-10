import { useEffect, useState } from "react";
import { useEventStream } from "../lib/stream";
import { phase } from "../lib/runView";
import { PROTOCOL_VIEWS } from "../protocols";
import { fmt, MonitorScene, narrate, PxBox, RuleSheet, S, StepChips } from "../ui";
import { actorText } from "../ui/ActorAvatar";
import { ConnDot, PausedBadge, pickProtocol, protocolIds, Rates, useJson } from "./common";
import { EveSwitch, HealthLights, type Health, type Info, eveUrl, Qr } from "./StageAside";
import { NowBox } from "./PartyPixel";
import { mailContent, screenLines, useMonitorBeats } from "./pixelBeats";
import { ChainExplain, explainedRound } from "./ChainExplain";
import { RoundLedger } from "./RoundLedger";
import { CaseExplain } from "./CaseExplain";
import { StartControl, type Status, useViewRound } from "./Party";

/**
 * 監控畫面 = Demo 投影畫面(Channel 的 / 與 /monitor;舊版 Stage 留在 /stage):
 * 上面是大字說明與錯誤率,中間是鏈式協定的逐步說明,下面是 Alice | 通道 | Bob 的動畫,右邊是手機掃的 QR、Eve 開關、連線自檢。
 * 講台投影:所有字至少 30px(.mon-floor)。協定的說明頁在開場簡報(deck/)裡,這裡只有 Demo。
 * 訂閱 teach 串流(雙方完整事件,只給 Channel 本機;契約 §5 v0.9.2),才看得到 s 與量測結果;
 * 從別台電腦開就退回公開串流。手機 Eve 永遠只有公開串流。
 */
export function Monitor() {
  const { view, online, teach } = useEventStream("teach");
  const health = useJson<Health>("/api/health", 2000);
  const info = useJson<Info>("/api/info", 700);   // 快一點:暫停時 Alice 按上一輪/下一輪,這裡要跟上
  // Demo 控制全部在這裡:Alice 的狀態(running、節奏、回看哪一輪)經 Channel 轉來,只准本機
  const ctl = useJson<Status>("/api/control", 1000);
  const viewing = useViewRound(ctl, view.runId, view.paused);
  const [sheet, setSheet] = useState(false);
  const [side, setSide] = useState(false);
  const allOk = !!health && health.substrate && health.alice && health.bob;
  // 點位元對照的某一欄就鎖定看那一輪(只影響這個畫面);換新的 run 就放開
  const [pin, setPin] = useState<number | null>(null);
  useEffect(() => setPin(null), [view.runId]);
  const focus = pin ?? (view.paused ? viewing.round : null);
  const beats = useMonitorBeats(view, focus);
  const a = screenLines(view, "alice");
  const b = screenLines(view, "bob");
  const msg = view.announcements[view.announcements.length - 1];
  const ph = phase(view);
  const busy = ph === "transmit" || ph === "test" || ph === "post";
  // 下次要跑的協定存在 Channel(Alice 畫面同步);點標題切換,run 進行中鎖住
  const ids = protocolIds(info?.protocols);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => setPicked(null), [info?.selected]);
  const chosen = picked ?? info?.selected ?? view.protocol ?? "cluster_dual_chain";
  const shown = busy ? view.protocol ?? chosen : chosen;
  const chained = PROTOCOL_VIEWS[shown]?.chained ?? true;
  const title = view.started && view.protocol === shown ? view.started.spec.display_name_zh
    : PROTOCOL_VIEWS[shown]?.name ?? S.app;
  const switchProtocol = () => {
    if (busy || ids.length < 2) return;
    const next = ids[(ids.indexOf(shown) + 1) % ids.length];
    setPicked(next);
    void pickProtocol(next);
  };
  // 說明頁已搬到開場簡報:進來時把「Demo 說明進行中」關掉(舊版監控畫面可能留著 on)
  useEffect(() => {
    void fetch("/api/briefing", { method: "POST", headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ on: false }) }).catch(() => null);
  }, []);

  return (
    <div className="mon-floor flex h-full flex-col gap-3 p-4 pb-11 pr-14">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-1">
        <button type="button" onClick={switchProtocol} disabled={busy} title={S.teach.pick}
                className="text-left text-4xl font-bold hover:text-accent disabled:hover:text-fg-primary">
          {title}{!busy && ids.length > 1 && <span className="ml-3 text-fg-faint">⇄</span>}
        </button>
        {view.paused && <PausedBadge large />}
        {focus && <span className="font-pixel-zh text-state-warn">{fmt(S.control.viewing, { i: focus })}</span>}
        {pin && (
          <button type="button" onClick={() => setPin(null)}
                  className="mon-ctl rounded-full border-2 border-state-warn px-3 text-state-warn hover:bg-state-warn/10">
            {S.ledger.unpin}
          </button>
        )}
        <span className="mon-ctl ml-auto"><ConnDot online={online} /></span>
        <StartControl status={ctl} transmitting={ph === "transmit"} protocol={chosen} latest={view.currentRound}
                      viewing={viewing} className="mon-ctl flex flex-wrap items-center gap-x-2 gap-y-1" />
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-4">
        <div className="flex min-h-0 min-w-0 flex-col gap-3">
          <PxBox className="flex shrink-0 flex-col gap-3 px-8 py-3">
            {/* 五個階段排一行;下面左邊是「現在」大字與最近一則古典訊息,右邊是錯誤率 */}
            <StepChips step={narrate(view, "public").step} large flat={!chained} />
            <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-8">
              <div className="flex min-w-0 flex-col gap-1">
                <NowBox view={view} viewer="public" large chained={chained} chips={false} />
                <div className="flex min-w-0 items-baseline gap-x-3 font-pixel-zh">
                  <span className="shrink-0 text-fg-muted">✉</span>
                  {!msg && <span className="text-fg-faint">{S.px.noMsg}</span>}
                  {msg && (<>
                    <span className={`shrink-0 whitespace-nowrap ${actorText(msg.actor)}`}>
                      {msg.actor === "alice" ? "Alice → Bob" : msg.actor === "bob" ? "Bob → Alice" : S.role.system}
                    </span>
                    <span className="min-w-0 truncate">{msg.summary}</span>
                    {mailContent(view, msg) && <span className="min-w-0 truncate font-mono text-accent">{mailContent(view, msg)}</span>}
                  </>)}
                </div>
              </div>
              <Rates view={view} large compact />
            </div>
          </PxBox>
          {/* 位元對照 + 下面說明亮起來的那一欄(鏈式協定才有逐步說明) */}
          <RoundLedger view={view} teach={teach} chained={chained}
                       onSelect={(i) => setPin((p) => (p === i ? null : i))}
                       here={teach ? explainedRound(view, focus)?.round ?? null : focus ?? view.currentRound}>
            {chained ? <ChainExplain view={view} focus={focus} teach={teach} bare />
              : <CaseExplain view={view} focus={focus} teach={teach} />}
          </RoundLedger>
          <PxBox className="relative min-h-0 flex-1 overflow-hidden">
            <MonitorScene noText alice={beats.alice} bob={beats.bob} channel={beats.channel} mail={beats.mail}
                          aliceLines={a.lines} bobLines={b.lines} tone={a.tone} eveOn={health?.eve_enabled ?? true} />
            {/* 場景裡的字太小,標籤改用 HTML 畫在外面(30px) */}
            <span className="absolute left-4 top-2 font-bold text-actor-alice">Alice</span>
            <span className="absolute right-4 top-2 font-bold text-actor-bob">Bob</span>
            <span className="absolute left-1/2 top-2 -translate-x-1/2 text-accent-2">{S.px.quantum} · <span className="text-actor-eve">Eve</span></span>
            <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-fg-muted">{S.px.classical}</span>
          </PxBox>
        </div>
      </div>
      {/* 右邊拉出:QR、Eve 開關、連線自檢。收起時只剩把手;把手上的燈 = 連線自檢有沒有全綠 */}
      <div className={`fixed inset-y-0 right-0 z-40 flex items-center transition-transform duration-300 ${
        side ? "translate-x-0" : "translate-x-[calc(100%-2.5rem)]"}`}>
        <button type="button" onClick={() => setSide((x) => !x)} aria-expanded={side}
                className="mon-ctl flex w-10 flex-col items-center gap-2 rounded-l-lg bg-bg-raised border border-r-0 border-actor-eve/60 py-6 font-bold text-actor-eve shadow-glow">
          <span aria-hidden className={allOk ? "text-state-ok" : "text-state-danger"}>●</span>
          <span className="[writing-mode:vertical-rl]">{side ? S.stage.drawerClose : S.stage.drawerOpen}</span>
        </button>
        <aside className="flex h-full w-[32rem] bg-bg-base flex-col items-center justify-center gap-5 overflow-y-auto border-l border-line p-6 shadow-glow">
          <span className="text-center text-4xl font-bold text-actor-eve">{S.stage.scan}</span>
          <Qr url={eveUrl(info)} className="w-80" />
          <span className="break-all text-center font-mono text-fg-muted">{eveUrl(info)}</span>
          <EveSwitch enabled={health?.eve_enabled ?? null} />
          <HealthLights h={health} />
        </aside>
      </div>
      {/* 底部上拉:編碼表、鏈式規則、安全性與效率 */}
      <RuleSheet fixed open={sheet} onToggle={() => setSheet((x) => !x)} protocol={shown} rules={chained} />
    </div>
  );
}
