/**
 * 把 RunView 翻成 8-bit 場景要演的 beat。
 * 跟隨最新一輪,但每段至少演完一個節拍才換(中間的輪次略過),快速模式也不會亂跳。
 */
import { chainOf, phase, type RoundView, type RunView } from "../lib/runView";
import type { Bit } from "../lib/types";
import {
  MON, S, usePaced, useStamp, type ChannelBeat, type MailBeat, type StationBeat,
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

/** 古典通道最新一則訊息(信封) */
function useMail(v: RunView): MailBeat | null {
  const idx = usePaced(v.announcements.length, 1100);
  const a = v.announcements[idx - 1];
  if (!a || (a.actor !== "alice" && a.actor !== "bob")) return null;
  return { key: `${v.runId}-m${idx}`, from: a.actor };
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
export function usePartyBeats(v: RunView, role: Side): { beat: StationBeat | null; mail: MailBeat | null } {
  const sentNo = usePaced(v.currentRound || 0, pixelBeat);
  const mineNo = usePaced(lastWith(v.rounds, role)?.round ?? 0, pixelBeat);
  const mail = useMail(v);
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
export function useMonitorBeats(v: RunView): {
  alice: StationBeat | null; bob: StationBeat | null; channel: ChannelBeat | null; mail: MailBeat | null;
} {
  const no = usePaced(v.currentRound || 0, MONITOR_HOLD);
  const decNo = usePaced(lastWith(v.rounds, "alice")?.round ?? 0, pixelBeat);
  const mail = useMail(v);
  const r = no ? v.rounds[no - 1] : null;
  const key = r ? `${v.runId}-c${no}` : null;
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
