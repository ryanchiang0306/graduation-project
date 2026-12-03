// 契約 §5 的事件型別(以 docs/10-contract.md 的 TS 為準)
export type Bit = 0 | 1;
export type Basis = "Z" | "X";
export type Actor = "alice" | "bob" | "eve" | "system";
export type Complex = [number, number];
export type Matrix = { dim: number; data: Complex[][] };
export type Ratio = { num: number; den: number };
export type GateRef = { label: string; matrix: Matrix | null };
export type Extra = { extra: Record<string, unknown> };

export interface RunStarted {
  params: { rounds_n: number; min_key_rounds: number; min_check_rounds: number;
            threshold_check: Ratio; threshold_key: Ratio };
  spec: { id: string; display_name_zh: string; display_name_en: string;
          quantum_resource: string; qubits_prepared_per_round: number;
          qubits_sent_per_round: number; bits_per_round: number;
          lightweight_party: "alice" | "bob"; chains: string[] };
}
export interface RoundPrepared { resource: string; handles: string[]; alice_handles: string[];
                                 bob_handles: string[]; matrix: GateRef }
export interface PacketSent { handles: string[]; public_rho: Matrix; gates_applied: GateRef[] }
export interface PacketTapped { action: "pass" | "measure_resend" | "block"; basis: Basis | null;
                                outcome: Bit[] | null; resend: "as_measured" | "random" | null;
                                by_control: boolean }
export interface RoundMeasured { chain: string | null; control_bit: Bit | null; matrix: GateRef | null;
                                 outcome: Bit[] | null; bits: Bit[] | null }
export interface ChainUpdated { chain: string | null; from: Bit | null; to: Bit | null }
export interface AnnouncePublished { kind: string; summary: string }
export interface TestResultData { test: "check" | "key_sample"; errors: number; samples: number;
                                  rate: Ratio; threshold: Ratio; passed: boolean }
export interface PostprocessStep { step: "reconcile" | "verify" | "amplify"; detail: string; ok: boolean }
export interface KeyFinal { length: number; matched: boolean }
export interface RunAborted { reason: string; at_round: number | null }

export interface EventMap {
  "run.started": RunStarted;
  "round.prepared": RoundPrepared;
  "packet.sent": PacketSent;
  "packet.tapped": PacketTapped;
  "round.measured": RoundMeasured;
  "chain.updated": ChainUpdated;
  "announce.published": AnnouncePublished;
  "test.result": TestResultData;
  "postprocess.step": PostprocessStep;
  "key.final": KeyFinal;
  "run.aborted": RunAborted;
}
export type EventName = keyof EventMap;

export type LqkdEvent = {
  [E in EventName]: {
    v: 1; seq: number; run_id: string; protocol: string; event: E;
    round: number | null; actor: Actor; ts_ns: string; data: EventMap[E] & Extra;
  }
}[EventName];

export type StreamName = "public" | "alice" | "bob";
