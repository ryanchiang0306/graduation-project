// 協定 B:案例表協定(ryanchiang)。只用 ui/ 的共用元件與 tokens。
import type { ProtocolView } from "..";
import type { RunView } from "../../lib/runView";
import type { Complex } from "../../lib/types";
import { ChainBadge, PanelSection, type QResource, S, StateVectorView } from "../../ui";

const T = S.proto.case_chart;

// |C⟩ = ½(|0000⟩+|0110⟩+|1001⟩−|1111⟩),順序 S1,S2,S3,S4。
// 畫面一律「Alice 的 qubit 在前」:改排成 S3,S4,S1,S2 後,這個態的係數剛好不變。
const CLUSTER: Complex[] = Array.from({ length: 16 }, (_, i): Complex =>
  i === 0 || i === 6 || i === 9 ? [0.5, 0] : i === 15 ? [-0.5, 0] : [0, 0]);

const RESOURCE: QResource = { label: "|C⟩", amplitudes: CLUSTER, nQubits: 4, keep: 2 };

function ResourceCard() {
  return (
    <PanelSection label={T.resource}>
      <StateVectorView amplitudes={CLUSTER} nQubits={4} label="|C⟩" />
      <div className="mt-1 text-sm text-fg-muted">{T.order}</div>
    </PanelSection>
  );
}

/** 表 3.1:Alice 依 Bob 公布的操作怎麼量、怎麼換算。公開規則,不含任何執行中的資料 */
function CaseTable() {
  return (
    <PanelSection label={T.table}>
      <div className="mb-1 text-sm text-fg-muted">{T.order}</div>
      <div role="table" className="flex flex-col gap-1 text-sm">
        <div role="row" className="grid grid-cols-[5rem_1fr_1fr] gap-2 px-2 text-fg-muted">
          <span role="columnheader">{T.colBob}</span>
          <span role="columnheader">{T.colAlice}</span>
          <span role="columnheader">{T.colRule}</span>
        </div>
        {T.rows.map((r) => (
          <div role="row" key={r.bob} className="grid grid-cols-[5rem_1fr_1fr] gap-2 rounded-md border border-line bg-bg-base/60 px-2 py-1">
            <span role="cell" className="font-mono font-bold text-actor-bob">{r.bob}</span>
            <span role="cell" className="text-actor-alice">{r.alice}</span>
            <span role="cell" className="font-mono">{r.rule}</span>
          </div>
        ))}
      </div>
    </PanelSection>
  );
}

function Announcements(view: RunView) {
  const ops = view.announcements.find((a) => a.kind === "announce.ops")?.extra;
  const chains = view.chainsPublic;
  const l1 = typeof ops?.log_s1 === "string" ? ops.log_s1 : null;
  const l2 = typeof ops?.log_s2 === "string" ? ops.log_s2 : null;
  if (!(l1 && l2) && !chains) return <CaseTable />;
  const count: Record<string, number> = {};
  if (l1 && l2) for (let i = 0; i < l1.length; i++) {
    const k = `${l1[i]}⊗${l2[i]}`;
    count[k] = (count[k] ?? 0) + 1;
  }
  const nK = chains ? [...chains].filter((c) => c === "K").length : 0;
  const nC = chains ? chains.length - nK : 0;
  return (<>
    <CaseTable />
    <PanelSection label={T.announced}>
      <div className="flex flex-col gap-2">
        {l1 && l2 && (
          <div className="flex flex-wrap gap-3 font-mono text-base">
            {T.rows.map((r) => (
              <span key={r.bob}><span className="font-bold text-actor-bob">{r.bob}</span> {count[r.bob] ?? 0} {T.rounds}</span>
            ))}
          </div>
        )}
        {chains && (
          <div className="font-mono text-base">
            <ChainBadge chain="KEY" flat /> {nK} {T.rounds} · <ChainBadge chain="CHECK" flat /> {nC} {T.rounds}
          </div>
        )}
      </div>
    </PanelSection>
  </>);
}

export const caseChart: ProtocolView = {
  name: T.name,
  chained: false,
  resource: RESOURCE,
  resourceCard: ResourceCard,
  announcements: Announcements,
};
