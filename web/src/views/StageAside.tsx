import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { fmt, S } from "../ui";
import { themes } from "../ui/tokens";

/*
 * 投影畫面右側:手機掃的 QR code、Eve 開/關、連線自檢。
 * 監控畫面(Channel 首頁)與舊版 Stage(/stage)共用。
 */
export type Health = { alice: boolean; bob: boolean; substrate: boolean; phones: number; eve_enabled: boolean };

/** 開場自檢:三條連線 + 手機數。全綠才開始(對應 demo 腳本的檢查表) */
/** compact:只留燈號與名稱(監控畫面窄側欄,字 30px 放不下「已連線」) */
export function HealthLights({ h, compact = false }: { h: Health | null; compact?: boolean }) {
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
          {!compact && <span className={`ml-auto text-sm ${ok ? "text-state-ok" : "text-state-danger"}`}>{ok ? S.conn.online : S.conn.offline}</span>}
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
export function EveSwitch({ enabled }: { enabled: boolean | null }) {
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

export type Info = { eve_url?: string; run_id?: string | null; protocols?: string[]; selected?: string | null;
                     view_round?: number | null;
                     alice_page_url?: string | null; bob_page_url?: string | null };

export function eveUrl(info: Info | null): string {
  const fromServer = info?.eve_url;
  if (fromServer && !fromServer.includes("0.0.0.0")) return fromServer;
  return `${window.location.origin}/eve`;
}

export function Qr({ url, className = "w-56" }: { url: string; className?: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    // 本機產生,不用線上 QR 服務。深色碼、淺色底,手機才掃得到
    QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M",
                           color: { dark: themes.dark["bg-base"], light: themes.dark["fg-primary"] } })
      .then(setSvg).catch(() => setSvg(""));
  }, [url]);
  return <div className={`${className} rounded-md`} dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** Eve QR 下面:Alice、Bob 畫面的 QR(觀眾用手機看雙方畫面)。Bob 在 PC2 還沒連上時網址未知,顯示提示 */
export function PartyQrs({ info, qrClass, showUrl = false }: { info: Info | null; qrClass: string; showUrl?: boolean }) {
  const items = [
    { name: "Alice", url: info?.alice_page_url ?? null, color: "text-actor-alice" },
    { name: "Bob", url: info?.bob_page_url ?? null, color: "text-actor-bob" },
  ];
  return (
    <div className="flex w-full justify-center gap-4">
      {items.map(({ name, url, color }) => (
        <div key={name} className="flex min-w-0 flex-1 flex-col items-center gap-1" title={url ?? undefined}>
          <span className={`font-bold ${color}`}>{fmt(S.stage.partyScreen, { name })}</span>
          {url ? <Qr url={url} className={qrClass} />
            : <div className={`${qrClass} flex aspect-square items-center justify-center rounded-md border border-dashed border-line text-center text-sm text-fg-muted`}>{S.stage.partyUnknown}</div>}
          {showUrl && url && <span className="break-all text-center font-mono text-xs text-fg-muted">{url}</span>}
        </div>
      ))}
    </div>
  );
}

/** 右側欄:QR + 網址 + Eve 開關 + (還沒開始時)連線自檢 */
export function StageAside({ info, health, busy, compact = false }: {
  info: Info | null; health: Health | null; busy: boolean; compact?: boolean;
}) {
  const url = eveUrl(info);
  return (
    <aside className={`glass relative flex ${compact ? "w-60 gap-3 p-4" : "w-72 gap-4 p-6"} flex-col items-center self-start rounded-lg shadow-glow`}>
      <div className="text-center text-lg font-bold text-actor-eve">{S.stage.scan}</div>
      <Qr url={url} className={compact ? "w-44" : "w-56"} />
      <div className="break-all text-center font-mono text-sm text-fg-muted">{url}</div>
      <PartyQrs info={info} qrClass={compact ? "w-20" : "w-24"} showUrl={!compact} />
      <EveSwitch enabled={health?.eve_enabled ?? null} />
      {!busy && <HealthLights h={health} />}
    </aside>
  );
}
