import { S } from "./strings";

/** KEY / CHECK:固定配色 + 文字 + 形狀(■ / ◆),色盲也分得出來 */
export function ChainBadge({ chain, full = false }: { chain: string | null; full?: boolean }) {
  if (chain === "KEY") {
    return (
      <span className="inline-flex items-center gap-1 rounded-sm border-2 border-chain-key px-2 font-mono font-bold text-chain-key">
        <span aria-hidden>■</span>{full ? S.chain.keyFull : S.chain.KEY}
      </span>
    );
  }
  if (chain === "CHECK") {
    return (
      <span className="inline-flex items-center gap-1 rounded-sm border-2 border-dashed border-chain-check px-2 font-mono font-bold text-chain-check">
        <span aria-hidden>◆</span>{full ? S.chain.checkFull : S.chain.CHECK}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-sm border-2 border-line px-2 font-mono text-fg-faint">
      {chain ?? S.chain.hidden}
    </span>
  );
}
