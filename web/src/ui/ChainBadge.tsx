import { S } from "./strings";

/**
 * KEY / CHECK:固定配色 + 文字 + 形狀(■ / ◆),色盲也分得出來。
 * flat:非鏈式協定(案例表)沒有「鏈」的概念,同一個資料改顯示成回合用途(金鑰位元 / 檢查位元)。
 */
export function ChainBadge({ chain, full = false, flat = false }: { chain: string | null; full?: boolean; flat?: boolean }) {
  if (chain === "KEY") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border-2 border-chain-key bg-chain-key/10 px-3 font-mono font-bold text-chain-key">
        <span aria-hidden>■</span>{flat ? S.chain.flatKEY : full ? S.chain.keyFull : S.chain.KEY}
      </span>
    );
  }
  if (chain === "CHECK") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border-2 border-dashed border-chain-check bg-chain-check/10 px-3 font-mono font-bold text-chain-check">
        <span aria-hidden>◆</span>{flat ? S.chain.flatCHECK : full ? S.chain.checkFull : S.chain.CHECK}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border-2 border-line px-3 font-mono text-fg-faint">
      {chain ?? S.chain.hidden}
    </span>
  );
}
