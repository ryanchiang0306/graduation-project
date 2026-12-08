import { useEffect, useState, type ReactNode } from "react";
import type { PartySide } from "../lib/runView";
import { S } from "./strings";

/**
 * 底部抽屜:論文裡的規則與表 1–3。
 * 表 1、表 2 由映射公式直接算出(與 tests/test_cluster_dual_chain_ideal.py 的 TABLE1 / Table 2 一致);
 * 表 3 是 tests/test_cluster_dual_chain_intercept.py 的 TABLE3(qmath 精確計算驗證過)。
 */

type Bits = [number, number];
const rMap = (s: number, [a1, a2]: Bits): Bits => (s === 0 ? [a1 ^ a2, a1] : [a2, a1 ^ a2]);
const b = (x: Bits) => `${x[0]}${x[1]}`;
const ALL: Bits[] = [[0, 0], [0, 1], [1, 0], [1, 1]];

const TABLE1 = [0, 1].flatMap((s) => ALL.map((a) => {
  const k = rMap(s, a);
  return { s, a, k, next: k[0] ^ k[1] };
}));
const TABLE2 = (() => {
  let s = 0;
  return ([[0, 1], [0, 1], [1, 1], [0, 0]] as Bits[]).map((a, i) => {
    const k = rMap(s, a);
    const row = { i: i + 1, s, a, k, next: k[0] ^ k[1] };
    s = row.next;
    return row;
  });
})();
const TABLE3: [string, string, string, string, string][] = [
  ["(0, 0)", "1/2", "1/4", "1/2", "0"],
  ["(0, 1)", "3/4", "1/2", "3/4", "3/4"],
  ["(1, 0)", "3/4", "1/2", "3/4", "3/4"],
  ["(1, 1)", "1/2", "1/4", "0", "1/2"],
];

/** 拉出來時預設的分頁、要亮的列 */
export type SheetFocus = {
  tab: number;
  /** 表 1 第幾列(0–7 = s × 4 + MR_A) */
  t1Row: number | null;
  /** 閘規則亮哪一個 s */
  gateS: number | null;
  /** 鏈式更新那一條要不要亮 */
  update: boolean;
};
const NONE: SheetFocus = { tab: 0, t1Row: null, gateS: null, update: false };

/** 待機展示的步驟 → 焦點(示範那一輪:KEY 鏈、s = 0、MR_A = 01) */
export function stepFocus(step: number): SheetFocus {
  if (step === 7) return { tab: 1, t1Row: 1, gateS: 0, update: false };
  if (step === 6 || step === 9) return { ...NONE, tab: 2 };
  if (step === 10) return { ...NONE, tab: 3 };
  if (step === 4) return { tab: 0, t1Row: 1, gateS: 0, update: false };
  if (step === 5) return { tab: 0, t1Row: 1, gateS: 0, update: true };
  return NONE;
}

/** 儀表板:依這一輪自己這一側的 control bit 與測量結果,找出表 1 對應的那一列 */
export function roundFocus(side: PartySide | null, who: "alice" | "bob"): SheetFocus {
  const s = side?.control_bit;
  const out = side?.outcome;
  if ((s !== 0 && s !== 1) || !out || out.length !== 2) return NONE;
  const idx = ALL.findIndex((a) => {
    const got = who === "alice" ? a : rMap(s, a);   // Bob 的結果 = K = R_s(MR_A)
    return got[0] === out[0] && got[1] === out[1];
  });
  return idx < 0 ? NONE : { tab: 1, t1Row: s * 4 + idx, gateS: s, update: false };
}

export function RuleSheet({ open, onToggle, focus = NONE, nowLabel = S.sheet.now, fixed = false }: {
  open: boolean; onToggle: () => void; focus?: SheetFocus; nowLabel?: string;
  /** true:貼在視窗底部(儀表板);false:貼在外層 relative 容器底部(待機展示) */
  fixed?: boolean;
}) {
  const [tab, setTab] = useState(focus.tab);
  // 每次拉出來都跳到相關的分頁
  useEffect(() => { if (open) setTab(focus.tab); }, [open, focus.tab]);
  // 儀表板沒有外層 dialog 幫忙處理 Esc
  useEffect(() => {
    if (!fixed || !open) return;
    const f = (e: KeyboardEvent) => { if (e.key === "Escape") onToggle(); };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [fixed, open, onToggle]);

  return (
    <div className={`${fixed ? "fixed inset-x-3 z-30" : "absolute inset-x-6 z-10"} bottom-0 flex flex-col items-center transition-transform duration-[var(--tk-motion-slow)] ease-[var(--tk-ease-settle)] motion-reduce:transition-none ${
      open ? "translate-y-0" : "translate-y-[calc(100%-2.25rem)]"}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls="rule-sheet"
              aria-label={open ? S.sheet.close : S.sheet.open}
              className="flex h-9 items-center gap-2 rounded-t-lg border border-b-0 border-accent/50 bg-bg-panel px-5 text-sm font-bold text-accent shadow-glow hover:text-fg-primary">
        <span aria-hidden className={`inline-block transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}>▲</span>
        {open ? S.sheet.close : S.sheet.handle}
      </button>
      <section id="rule-sheet" aria-label={S.sheet.handle} inert={!open}
               className="flex max-h-[62vh] w-full flex-col gap-4 overflow-auto rounded-t-lg border border-b-0 border-accent/50 bg-bg-panel p-6 shadow-glow">
        <div role="tablist" className="flex flex-wrap items-center gap-2">
          {S.sheet.tabs.map((name, i) => (
            <button key={name} type="button" role="tab" aria-selected={tab === i} onClick={() => setTab(i)}
                    className={`rounded-full px-4 py-1 font-bold ${tab === i ? "btn-primary" : "border border-line text-fg-muted hover:text-fg-primary"}`}>
              {name}
            </button>
          ))}
          <span className="ml-auto text-sm text-fg-faint">{S.sheet.note}</span>
        </div>
        <div role="tabpanel">
          {tab === 0 && <Rules focus={focus} now={nowLabel} />}
          {tab === 1 && <Table1 hl={focus.t1Row} now={nowLabel} />}
          {tab === 2 && <Table2 />}
          {tab === 3 && <Table3 />}
        </div>
      </section>
    </div>
  );
}

// ---- 分頁內容 ----------------------------------------------------------------
function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-md border border-line bg-bg-base/60 p-4">
      <h3 className="m-0 text-base font-bold text-fg-muted">{title}</h3>
      {children}
    </div>
  );
}

const Now = ({ label }: { label: string }) => <span className="ml-2 rounded-full bg-accent/20 px-2 py-0.5 font-sans text-sm text-accent">{label}</span>;

function Rules({ focus, now }: { focus: SheetFocus; now: string }) {
  const row = (s: number) => `border-t border-line ${focus.gateS === s ? "bg-accent/15" : ""}`;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title={S.sheet.resource}>
        <span className="font-mono text-lg font-bold text-gradient">|C⟩ = ½(|0000⟩ + |0110⟩ + |1001⟩ − |1111⟩)</span>
        <span className="text-sm text-fg-muted">qA1 qA2 qB1 qB2</span>
      </Card>
      <Card title={S.sheet.gates}>
        <table className="w-full border-collapse text-left font-mono text-lg">
          <thead><tr className="text-sm text-fg-faint">{S.sheet.gateCols.map((c) => <th key={c} className="py-1 pr-4 font-sans">{c}</th>)}</tr></thead>
          <tbody>
            {[0, 1].map((s) => (
              <tr key={s} className={row(s)}>
                <td className="py-1.5 pr-4">s = {s}</td>
                <td className="py-1.5 pr-4 text-actor-bob">{s === 0 ? "H ⊗ I" : "I ⊗ H"}</td>
                <td className="py-1.5 pr-4 text-actor-alice">{s === 0 ? "I ⊗ H" : "H ⊗ I"}{focus.gateS === s && <Now label={now} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Card title={S.sheet.mapping}>
        <span className="font-mono text-lg">R₀(a₁, a₂) = (a₁ ⊕ a₂, a₁)</span>
        <span className="font-mono text-lg">R₁(a₁, a₂) = (a₂, a₁ ⊕ a₂)</span>
      </Card>
      <Card title={S.sheet.update}>
        <span className={`font-mono text-lg ${focus.update ? "rounded-md bg-accent/15 px-2" : ""}`}>{S.sheet.updateBob}{focus.update && <Now label={now} />}</span>
        <span className="font-mono text-lg">{S.sheet.updateAlice}</span>
        <span className="text-sm text-fg-muted">{S.sheet.updateNote}</span>
      </Card>
      <Card title={S.sheet.rates}>
        <span className="font-mono text-lg">{S.sheet.qc}</span>
        <span className="font-mono text-lg">{S.sheet.qk}</span>
      </Card>
    </div>
  );
}

function Grid({ title, cols, note, children }: { title: string; cols: readonly string[]; note: string; children: ReactNode }) {
  return (
    <Card title={title}>
      <table className="w-full border-collapse text-center font-mono text-lg">
        <thead><tr className="text-sm text-fg-faint">{cols.map((c) => <th key={c} className="px-3 py-1 font-sans">{c}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
      <span className="text-sm text-fg-muted">{note}</span>
    </Card>
  );
}

function Table1({ hl, now }: { hl: number | null; now: string }) {
  return (
    <Grid title={S.sheet.t1} cols={S.sheet.t1Cols} note={S.sheet.t1Note}>
      {TABLE1.map((r, i) => (
        <tr key={i} className={`border-t border-line ${i === hl ? "bg-accent/15" : ""} ${i === 4 ? "border-t-2 border-t-accent/40" : ""}`}>
          <td className="px-3 py-1.5">{r.s}</td>
          <td className="px-3 py-1.5 text-actor-alice">{b(r.a)}</td>
          <td className="px-3 py-1.5 text-actor-bob">{b(r.k)}</td>
          <td className="px-3 py-1.5 font-bold text-chain-key">{b(r.k)}</td>
          <td className="px-3 py-1.5">{r.next}{i === hl && <Now label={now} />}</td>
        </tr>
      ))}
    </Grid>
  );
}

function Table2() {
  return (
    <Grid title={S.sheet.t2} cols={S.sheet.t2Cols} note={S.sheet.t2Note}>
      {TABLE2.map((r) => (
        <tr key={r.i} className="border-t border-line">
          <td className="px-3 py-1.5">{r.i}</td>
          <td className="px-3 py-1.5">{r.s}</td>
          <td className="px-3 py-1.5 text-actor-alice">{b(r.a)}</td>
          <td className="px-3 py-1.5 font-bold text-chain-key">{b(r.k)}</td>
          <td className="px-3 py-1.5">{r.next}</td>
        </tr>
      ))}
    </Grid>
  );
}

function Table3() {
  return (
    <Grid title={S.sheet.t3} cols={S.sheet.t3Cols} note={S.sheet.t3Note}>
      {TABLE3.map((r) => (
        <tr key={r[0]} className="border-t border-line">
          {r.map((v, i) => <td key={i} className={`px-3 py-1.5 ${i === 0 ? "" : "font-bold text-state-danger"}`}>{v}</td>)}
        </tr>
      ))}
    </Grid>
  );
}
