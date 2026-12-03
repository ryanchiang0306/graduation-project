import type { Bit } from "../lib/types";

/** 等寬、分組;disclosed 內的位置用刪除線標示為已公開(不進金鑰) */
export function BitString({ bits, group = 4, disclosed, max = 256, tiles = false }: {
  bits: (Bit | null)[] | null; group?: number; disclosed?: Set<number>; max?: number; tiles?: boolean;
}) {
  if (!bits) return <span className="font-mono text-fg-faint">—</span>;
  if (tiles) {
    // 少量位元(一輪的測量結果)畫成方塊,一眼看得出來
    return (
      <span className="inline-flex gap-1.5">
        {bits.map((b, i) => (
          <span key={i} className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-line bg-bg-base/60 font-mono text-xl font-bold">
            {b ?? "·"}
          </span>
        ))}
      </span>
    );
  }
  const shown = bits.slice(0, max);
  return (
    <span className="inline-flex flex-wrap gap-x-2 font-mono text-lg tracking-wider">
      {Array.from({ length: Math.ceil(shown.length / group) }, (_, g) => (
        <span key={g}>
          {shown.slice(g * group, g * group + group).map((b, k) => {
            const i = g * group + k;
            const pub = disclosed?.has(i);
            return <span key={k} className={pub ? "text-fg-faint line-through" : ""}>{b ?? "·"}</span>;
          })}
        </span>
      ))}
      {bits.length > max && <span className="text-fg-faint">… (+{bits.length - max})</span>}
    </span>
  );
}
