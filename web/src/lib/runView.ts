/**
 * 把事件串流歸納成畫面要的狀態。純函式,畫面只讀這裡的結果。
 * 兩個協定吃同一份 schema,所以這裡不認協定 id;協定專屬資訊只從 extra 讀。
 */
import type {
  AnnouncePublished, Bit, Extra, GateRef, KeyFinal, LqkdEvent, Matrix, PacketTapped,
  PostprocessStep, RunAborted, RunStarted, TestResultData,
} from "./types";

export interface PartySide {
  chain: string | null;
  control_bit: Bit | null;
  next_bit: Bit | null;
  matrix: GateRef | null;
  outcome: Bit[] | null;
  bits: Bit[] | null;
}

export interface RoundView {
  round: number;
  prepared: boolean;
  handles: string[];
  aliceHandles: string[];
  bobHandles: string[];
  sent: boolean;
  publicRho: Matrix | null;
  tapped: PacketTapped | null;
  alice: PartySide | null;
  bob: PartySide | null;
  /** 公開的鏈別(公布鏈分配後才有) */
  publicChain: string | null;
  /** 量子資源名稱(round.prepared) */
  resource: string | null;
  /** 通道上的封包內容(packet.sent):只有 handle、已套用的閘與公開約化態,沒有態向量 */
  packet: { handles: string[]; gates: GateRef[] } | null;
}

export interface RunView {
  runId: string | null;
  protocol: string | null;
  started: RunStarted | null;
  rounds: RoundView[];          // index = round - 1
  currentRound: number;         // 最後一個送出的輪次
  lastSentSeq: number;          // 給封包動畫判斷「新封包」
  chainsPublic: string | null;  // "KCKK..." 由公布訊息 extra 取得
  initialBits: Record<string, number> | null;
  /** 古典通道上的公開訊息;actor = 送出的一方(畫面用來決定信封往哪飛) */
  announcements: (AnnouncePublished & Extra & { actor: string })[];
  tests: Partial<Record<"check" | "key_sample", TestResultData & { actor: string }>>;
  post: (PostprocessStep & { actor: string })[];
  keyFinal: KeyFinal | null;
  aborted: RunAborted | null;
  eveRounds: number;            // Eve 真的有動(測量或丟棄)的輪數
  paused: boolean;              // Alice 暫停傳輸中(古典訊息 run.pace,契約 §3.4)
  log: LqkdEvent[];
}

export function emptyView(): RunView {
  return {
    runId: null, protocol: null, started: null, rounds: [], currentRound: 0, lastSentSeq: 0,
    chainsPublic: null, initialBits: null, announcements: [], tests: {}, post: [],
    keyFinal: null, aborted: null, eveRounds: 0, paused: false, log: [],
  };
}

const LOG_LIMIT = 300;

/** 日誌只放流程事件與 Eve 真的動手的輪次;每輪的例行事件看時間軸 */
export function isLogWorthy(e: LqkdEvent): boolean {
  if (e.round === null) return true;
  return e.event === "packet.tapped" && e.data.action !== "pass";
}

function ensureRound(v: RunView, i: number): RoundView {
  while (v.rounds.length < i) {
    v.rounds.push({
      round: v.rounds.length + 1, prepared: false, handles: [], aliceHandles: [], bobHandles: [],
      sent: false, publicRho: null, tapped: null, alice: null, bob: null, publicChain: null,
      resource: null, packet: null,
    });
  }
  return v.rounds[i - 1];
}

function side(r: RoundView, actor: string): PartySide | null {
  if (actor !== "alice" && actor !== "bob") return null;
  if (!r[actor]) {
    r[actor] = { chain: null, control_bit: null, next_bit: null, matrix: null, outcome: null, bits: null };
  }
  return r[actor];
}

const CHAIN_LETTER: Record<string, string> = { K: "KEY", C: "CHECK" };

/** 不可變更新:回傳新的 RunView(React 友善)。 */
export function reduce(prev: RunView, e: LqkdEvent): RunView {
  const v: RunView = { ...prev, rounds: prev.rounds, log: prev.log };
  if (v.runId !== e.run_id) {
    Object.assign(v, emptyView(), { runId: e.run_id });
  }
  v.protocol = e.protocol;
  if (isLogWorthy(e)) v.log = [...v.log.slice(-(LOG_LIMIT - 1)), e];

  const touchRound = (i: number): RoundView => {
    if (v.rounds === prev.rounds) v.rounds = [...prev.rounds];
    const r = ensureRound(v, i);
    const copy: RoundView = {
      ...r, alice: r.alice && { ...r.alice }, bob: r.bob && { ...r.bob },
    };
    v.rounds[i - 1] = copy;
    return copy;
  };

  switch (e.event) {
    case "run.started": {
      v.started = e.data;
      v.rounds = [];
      ensureRound(v, e.data.params.rounds_n);
      break;
    }
    case "round.prepared": {
      if (e.round == null) break;
      const r = touchRound(e.round);
      r.prepared = true;
      r.handles = e.data.handles;
      r.aliceHandles = e.data.alice_handles;
      r.bobHandles = e.data.bob_handles;
      r.resource = e.data.resource;
      break;
    }
    case "packet.sent": {
      if (e.round == null) break;
      const r = touchRound(e.round);
      r.sent = true;
      r.publicRho = e.data.public_rho;
      r.packet = { handles: e.data.handles, gates: e.data.gates_applied };
      v.currentRound = Math.max(v.currentRound, e.round);
      v.lastSentSeq = e.seq;
      break;
    }
    case "packet.tapped": {
      if (e.round == null) break;
      const r = touchRound(e.round);
      r.tapped = e.data;
      if (e.data.action !== "pass") v.eveRounds += 1;
      break;
    }
    case "round.measured": {
      if (e.round == null) break;
      const r = touchRound(e.round);
      const s = side(r, e.actor);
      if (s) Object.assign(s, { chain: e.data.chain, control_bit: e.data.control_bit,
                                matrix: e.data.matrix, outcome: e.data.outcome, bits: e.data.bits });
      break;
    }
    case "chain.updated": {
      if (e.round == null) break;
      const r = touchRound(e.round);
      const s = side(r, e.actor);
      if (s) { s.chain = e.data.chain ?? s.chain; s.next_bit = e.data.to; }
      break;
    }
    case "announce.published": {
      v.announcements = [...v.announcements, { ...e.data, actor: e.actor }];
      const extra = e.data.extra;
      if (e.data.kind === "run.pace") v.paused = extra.paused === true;
      // 傳輸結束後不可能還在暫停(Bob 收完才會送 transmission.complete)
      if (e.data.kind === "transmission.complete") v.paused = false;
      const chains = extra.chains;
      if (typeof chains === "string") {
        v.chainsPublic = chains;
        v.rounds = v.rounds.map((r, i) => ({ ...r, publicChain: CHAIN_LETTER[chains[i]] ?? null }));
      }
      const bits = Object.fromEntries(
        Object.entries(extra).filter(([k, val]) => k.startsWith("s_") && typeof val === "number"),
      ) as Record<string, number>;
      if (Object.keys(bits).length) v.initialBits = bits;
      break;
    }
    case "test.result":
      v.tests = { ...v.tests, [e.data.test]: { ...e.data, actor: e.actor } };
      break;
    case "postprocess.step":
      v.post = [...v.post, { ...e.data, actor: e.actor }];
      break;
    case "key.final":
      v.keyFinal = e.data;
      break;
    case "run.aborted":
      v.aborted = e.data;
      break;
  }
  return v;
}

export function reduceAll(events: LqkdEvent[]): RunView {
  return events.reduce(reduce, emptyView());
}

/** 某一輪對「這個畫面」來說的鏈別:自己知道的私有鏈別優先,否則用公開的。 */
export function chainOf(r: RoundView, viewer: "alice" | "bob" | "public"): string | null {
  if (viewer !== "public") {
    const mine = r[viewer]?.chain;
    if (mine) return mine;
  }
  return r.publicChain;
}

export function phase(v: RunView): "idle" | "transmit" | "test" | "post" | "done" | "aborted" {
  if (v.aborted) return "aborted";
  if (v.keyFinal) return "done";
  if (v.post.length) return "post";
  if (v.tests.check || v.tests.key_sample || v.chainsPublic) return "test";
  if (v.started) return "transmit";
  return "idle";
}
