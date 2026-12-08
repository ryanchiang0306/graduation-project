// 協定 A(ryanchiang)。只用 ui/ 的共用元件與 tokens。
import type { ProtocolView } from "..";
import type { RunView } from "../../lib/runView";
import type { Complex } from "../../lib/types";
import { ChainBadge, ControlBitView, PanelSection, type QResource, S, StateVectorView } from "../../ui";

const T = S.proto.cluster_dual_chain;

// |C⟩ = ½(|0000⟩+|0110⟩+|1001⟩−|1111⟩),順序 qA1,qA2,qB1,qB2(公開的資源定義)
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

function Announcements(view: RunView) {
  const bits = view.initialBits;
  const chains = view.chainsPublic;
  if (!bits && !chains) return null;
  const nK = chains ? [...chains].filter((c) => c === "K").length : 0;
  const nC = chains ? chains.length - nK : 0;
  return (
    <PanelSection label={T.announced}>
      <div className="flex flex-col gap-2">
        {bits && (
          <div className="flex flex-wrap gap-4">
            {"s_key" in bits && <span className="inline-flex items-center gap-2"><ChainBadge chain="KEY" /><ControlBitView name="s₀" from={bits.s_key as 0 | 1} /></span>}
            {"s_check" in bits && <span className="inline-flex items-center gap-2"><ChainBadge chain="CHECK" /><ControlBitView name="s₀" from={bits.s_check as 0 | 1} /></span>}
          </div>
        )}
        {chains && (
          <div className="font-mono text-base">
            <ChainBadge chain="KEY" /> {nK} {T.rounds} · <ChainBadge chain="CHECK" /> {nC} {T.rounds}
          </div>
        )}
      </div>
    </PanelSection>
  );
}

export const clusterDualChain: ProtocolView = {
  name: T.name,
  chained: true,
  resource: RESOURCE,
  resourceCard: ResourceCard,
  announcements: Announcements,
};
