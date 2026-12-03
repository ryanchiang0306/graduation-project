import type { Bit } from "../lib/types";

/** 等寬、分組;disclosed 內的位置用刪除線標示為已公開(不進金鑰) */
export function BitString({ bits, group = 4, disclosed, max = 256 }: {
  bits: (Bit | null)[] | null; group?: number; disclosed?: Set<number>; max?: number;
}) {
  if (!bits) return <span className="font-mono text-fg-faint">—</span>;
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
