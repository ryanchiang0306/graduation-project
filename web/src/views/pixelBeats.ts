/**
 * 把 RunView 翻成 8-bit 場景要演的 beat。
 * 跟隨最新一輪,但每段至少演完一個節拍才換(中間的輪次略過),快速模式也不會亂跳。
 */
import { useEffect, useRef, useState } from "react";
import { percent } from "../lib/ratio";
import { chainOf, phase, type RoundView, type RunView } from "../lib/runView";
import type { Bit } from "../lib/types";
import { PROTOCOL_VIEWS } from "../protocols";
import {
  MAIL_FLY, MON, S, usePaced, useStamp, type ChannelBeat, type MailBeat, type StationBeat,
} from "../ui";
import { pixelBeat } from "../ui/tokens";

type Side = "alice" | "bob";

function lastWith(rounds: RoundView[], who: Side): RoundView | null {
  for (let i = rounds.length - 1; i >= 0; i--) if (rounds[i][who]) return rounds[i];
  return null;
}

function bitsOf(r: RoundView, who: Side): (Bit | null)[] | null {
  const s = r[who];
  return s?.bits ?? s?.outcome ?? null;
}

/** 古典訊息裡公開、而且看得懂的內容(只用公開串流本來就有的欄位) */
export function mailContent(v: RunView, a: RunView["announcements"][number]): string | null {
  const x = a.extra;
  if (typeof x.chains === "string") {
    const c = x.chains;
    const flat = PROTOCOL_VIEWS[v.protocol ?? ""]?.chained === false;
    return `${flat ? S.px.chainsLabelFlat : S.px.chainsLabel} ${c.length > 28 ? `${c.slice(0, 28)}…(${c.length})` : c}`;
  }
  const bits = Object.entries(x).filter(([k, val]) => k.startsWith("s_") && typeof val === "number");
  if (bits.length) return bits.map(([k, val]) => `${k}=${val}`).join("  ");
  const t = a.kind === "test.check_result" ? v.tests.check : a.kind === "test.key_result" ? v.tests.key_sample : null;
  if (t) return `${t.errors}/${t.samples} = ${percent(t.rate)}(${t.passed ? S.test.passed : S.test.failed})`;
  return null;
}

/**
 * 古典通道的訊息排隊,一則一則演(第 i 則至少停 holdFor(i) 毫秒)。
 * 剛打開畫面(或重連)時伺服器補發的舊訊息不排隊,直接跳到最後一則;之後即時進來的一則都不漏。
 */
function useMailQueue(total: number, holdFor: (i: number) => number): number {
  const [shown, setShown] = useState(total);
  const holdMs = holdFor(shown);
  const last = useRef(0);
  const mounted = useRef(Date.now());
  useEffect(() => {
    if (total < shown) { setShown(total); return; }        // 換了新的 run
    if (total === shown) return;
    if (Date.now() - mounted.current < 1500) { setShown(total); return; }   // 補發的歷史
    const wait = Math.max(0, last.current + holdMs - Date.now());
    const t = window.setTimeout(() => { last.current = Date.now(); setShown((n) => n + 1); }, wait);
    return () => window.clearTimeout(t);
  }, [total, shown, holdMs]);
  return shown;
}

/** 有內容的訊息多停一會兒,信封到了之後內容才看得清楚 */
const CONTENT_READ_MS = 2200;

function useMail(v: RunView, holdMs: number): MailBeat | null {
  const idx = useMailQueue(v.announcements.length, (i) => {
    const a = v.announcements[i - 1];
    return holdMs + (a && mailContent(v, a) ? CONTENT_READ_MS : 0);
  });
  const a = v.announcements[idx - 1];
  if (!a || (a.actor !== "alice" && a.actor !== "bob")) return null;
  return { key: `${v.runId}-m${idx}`, from: a.actor, summary: a.summary, content: mailContent(v, a) };
}

/** 電腦螢幕上的兩行字 */
export function screenLines(v: RunView, who: Side): { lines: string[]; tone: "default" | "ok" | "danger" } {
  const name = who === "alice" ? "ALICE" : "BOB";
  const ph = phase(v);
  if (ph === "done") return { lines: [name, v.keyFinal?.matched ? "KEY OK" : "ERROR"], tone: v.keyFinal?.matched ? "ok" : "danger" };
  if (ph === "aborted") return { lines: [name, "ABORT"], tone: "danger" };
  if (ph === "idle") return { lines: [name, "READY"], tone: "default" };
  if (who === "alice") {
    const sent = v.rounds.filter((r) => r.sent).length;
    const used = v.rounds.filter((r) => r.alice).length;
    return { lines: [name, `qA ${sent - used}`], tone: "default" };
  }
  return { lines: [name, `RX ${v.rounds.filter((r) => r.bob).length}`], tone: "default" };
}

/** Alice / Bob 自己的畫面 */
export function usePartyBeats(v: RunView, role: Side, focus: number | null = null): { beat: StationBeat | null; mail: MailBeat | null } {
  const sentNo = usePaced(v.currentRound || 0, pixelBeat);
  const mineNo = usePaced(lastWith(v.rounds, role)?.round ?? 0, pixelBeat);
  const mail = useMail(v, MAIL_FLY.station + 500);
  const f = focus ? v.rounds[focus - 1] : null;
  if (f) {
    // 暫停時回看某一輪:重演那一輪(key 加 v,從最新切過來也會重播)
    const mine = f[role];
    const beat: StationBeat | null = role === "alice"
      ? mine ? { key: `${v.runId}-v${focus}`, kind: "decode", gate: null, bits: bitsOf(f, "alice"), chain: chainOf(f, "alice") }
             : { key: `${v.runId}-v${focus}`, kind: "prep", gate: S.px.prepGate, bits: null, chain: null }
      : mine ? { key: `${v.runId}-v${focus}`, kind: "recv", gate: f.bob?.matrix?.label ?? null, bits: f.bob?.outcome ?? null, chain: chainOf(f, "bob") }
             : null;
    return { beat, mail };
  }
  let beat: StationBeat | null = null;
  if (role === "alice") {
    const r = mineNo ? v.rounds[mineNo - 1] : null;
    const s = sentNo ? v.rounds[sentNo - 1] : null;
    if (r) {
      beat = { key: `${v.runId}-d${mineNo}`, kind: "decode", gate: null, bits: bitsOf(r, "alice"), chain: chainOf(r, "alice") };
    } else if (s) {
      beat = { key: `${v.runId}-p${sentNo}`, kind: "prep", gate: S.px.prepGate, bits: null, chain: null };
    }
  } else {
    const r = mineNo ? v.rounds[mineNo - 1] : null;
    if (r) {
      beat = { key: `${v.runId}-r${mineNo}`, kind: "recv", gate: r.bob?.matrix?.label ?? null,
               bits: r.bob?.outcome ?? null, chain: chainOf(r, "bob") };
    }
  }
  return { beat, mail };
}

/** 一輪在監控畫面要演多久才換下一輪 */
export const MONITOR_HOLD = 3400;

/** 監控畫面:Alice 製備送出 → 通道(Eve)→ Bob 測量,串成一段 */
export function useMonitorBeats(v: RunView, focus: number | null = null): {
  alice: StationBeat | null; bob: StationBeat | null; channel: ChannelBeat | null; mail: MailBeat | null;
} {
  const pacedNo = usePaced(v.currentRound || 0, MONITOR_HOLD);
  const pacedDec = usePaced(lastWith(v.rounds, "alice")?.round ?? 0, pixelBeat);
  const mail = useMail(v, MAIL_FLY.monitor + 500);
  // 暫停時回看某一輪:整段(Alice 送出 → 通道 → Bob)重演那一輪
  const viewing = !!(focus && v.rounds[focus - 1]);
  const no = viewing ? focus! : pacedNo;
  const decNo = viewing ? 0 : pacedDec;
  const r = no ? v.rounds[no - 1] : null;
  const key = r ? `${v.runId}-c${no}${viewing ? "v" : ""}` : null;
  const t0 = useStamp(key);
  // 沒有 packet.tapped 但 Bob 已經量到了 → 當作放行(Eve 關掉時)
  const action = r ? r.tapped?.action ?? (r.bob ? "pass" : null) : null;
  const tapT = useStamp(key && action ? `${key}-${action}` : null);
  const leg2Abs = t0 + MON.enter + MON.leg;
  const leg2Start = Math.max(leg2Abs, tapT);
  const bobT = useStamp(key && r?.bob ? `${key}-b` : null);

  const dec = decNo ? v.rounds[decNo - 1] : null;
  const alice: StationBeat | null = dec
    ? { key: `${v.runId}-d${decNo}`, kind: "decode", gate: null, bits: bitsOf(dec, "alice"), chain: chainOf(dec, "public") }
    : r && key ? { key: `${key}-a`, kind: "prep", gate: S.px.prepGate, bits: null, chain: null } : null;

  const channel: ChannelBeat | null = r && key
    ? { key, action, delay: MON.enter, leg2Delay: action ? leg2Start - tapT : null }
    : null;

  // Bob 在光子飛到之後才開始演(就算事件早就到了)
  const bob: StationBeat | null = r?.bob && key && action !== "block"
    ? { key: `${key}-b`, kind: "recv", gate: r.bob.matrix?.label ?? null, bits: r.bob.outcome ?? null,
        chain: chainOf(r, "public"), delay: Math.max(leg2Start + MON.leg, bobT) - bobT }
    : null;
  return { alice: dec || r ? alice : null, bob, channel, mail };
}
