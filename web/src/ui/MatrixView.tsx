import { formatComplex, isUnitary, ket, purity, sign } from "../lib/complex";
import type { Complex, GateRef, Matrix } from "../lib/types";
import { S } from "./strings";

export function MatrixView({ gate, matrix, label }: { gate?: GateRef | null; matrix?: Matrix | null; label?: string }) {
  const m = matrix ?? gate?.matrix ?? null;
  const name = label ?? gate?.label ?? "";
  if (!m) {
    return <div className="font-mono text-fg-muted">{name || "—"}</div>;
  }
  const unitary = isUnitary(m);
  return (
    <figure className="inline-flex flex-col gap-1">
      <figcaption className="flex items-center gap-2 text-sm">
        <span className="font-mono text-base font-bold">{name}</span>
        <span className="text-fg-muted">{S.field.dim} {m.dim}×{m.dim}</span>
        <span className={unitary ? "text-state-ok" : "text-state-warn"}>{unitary ? S.field.unitary : S.field.notUnitary}</span>
      </figcaption>
      <MatrixGrid data={m.data} />
    </figure>
  );
}

function MatrixGrid({ data }: { data: Complex[][] }) {
  return (
    <div className="inline-grid gap-x-3 gap-y-0.5 border-x-2 border-fg-muted px-2 font-mono text-sm"
         style={{ gridTemplateColumns: `repeat(${data.length}, auto)` }}>
      {data.flatMap((row, i) => row.map((c, j) => {
        const s = sign(c);
        return (
          <span key={`${i}-${j}`} className={`text-right ${s === 0 ? "text-fg-faint" : s < 0 ? "text-amp-neg" : "text-fg-primary"}`}>
            {formatComplex(c)}
          </span>
        );
      }))}
    </div>
  );
}

export function DensityMatrixView({ rho, label = "ρ" }: { rho: Matrix | null; label?: string }) {
  if (!rho) return <div className="font-mono text-fg-faint">—</div>;
  return (
    <figure className="inline-flex flex-col gap-1">
      <figcaption className="flex items-center gap-2 text-sm">
        <span className="font-mono text-base font-bold">{label}</span>
        <span className="text-fg-muted">{S.field.purity} = {purity(rho).toFixed(3)}</span>
      </figcaption>
      <MatrixGrid data={rho.data} />
    </figure>
  );
}

/** 只畫公開資源定義或教學案例;不讀執行中的聯合態 */
export function StateVectorView({ amplitudes, nQubits, label }: { amplitudes: Complex[]; nQubits: number; label?: string }) {
  const terms = amplitudes.map((a, i) => ({ a, i })).filter(({ a }) => sign(a) !== 0);
  return (
    <div className="flex flex-col gap-1">
      {label && <div className="font-mono font-bold">{label}</div>}
      <div className="flex flex-wrap items-baseline gap-x-2 font-mono text-lg">
        {terms.map(({ a, i }, k) => (
          <span key={i} className={sign(a) < 0 ? "text-amp-neg" : "text-amp-pos"}>
            {k > 0 && sign(a) > 0 ? "+ " : ""}{formatComplex(a)}{ket(i, nQubits)}
          </span>
        ))}
      </div>
    </div>
  );
}
