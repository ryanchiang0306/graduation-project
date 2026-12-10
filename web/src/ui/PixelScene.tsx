/**
 * 8-bit 像素場景(UI 規則 §4 第 5 項)。
 *
 * - <StationScene>:Alice / Bob 畫面下半部。Alice:電腦 ← 輸送帶 ← 叢集態工廠 → 量子通道;Bob 是鏡像
 * - <MonitorScene>:監控畫面。左 Alice、中間量子通道(Eve 站在上面)與古典通道、右 Bob
 *
 * 動畫 = 物理事件:每一段「beat」對應一件真的發生的事(製備送出、Eve 介入、Bob 測量、Alice 解碼、
 * 古典訊息),換一輪就重播一次,不無限循環。光子只是黃色小點,不帶任何態資訊。
 * 全部用 SVG 方塊畫(低解析度 viewBox 放大 + crispEdges),顏色只用 tokens 的 --px-* / --tk-*。
 */
import { createContext, useContext, useRef, type CSSProperties, type ReactNode } from "react";
import type { Bit } from "../lib/types";
import { S } from "./strings";

type Side = "alice" | "bob";

// ---------- 點陣圖 ----------

const COLORS: Record<string, string> = {
  K: "var(--px-ink)", W: "var(--px-light)", G: "var(--px-mid)", D: "var(--px-dark)",
  F: "var(--px-skin)", A: "var(--px-actor)", E: "var(--tk-actor-eve)",
  P: "var(--px-photon)", p: "var(--px-photon-glow)", Y: "var(--px-window)",
};

/** 一列一列的字元圖 → SVG 方塊(同色相鄰的合併成一條) */
function Sprite({ map, x = 0, y = 0, colors }: {
  map: readonly string[]; x?: number; y?: number; colors?: Record<string, string>;
}) {
  const rects: ReactNode[] = [];
  map.forEach((row, j) => {
    let i = 0;
    while (i < row.length) {
      const c = row[i];
      if (c === ".") { i++; continue; }
      let k = i;
      while (k < row.length && row[k] === c) k++;
      rects.push(<rect key={`${j}-${i}`} x={x + i} y={y + j} width={k - i} height={1} fill={colors?.[c] ?? COLORS[c]} />);
      i = k;
    }
  });
  return <g>{rects}</g>;
}

const PERSON = [
  "....KKKK....",
  "...KAAAAK...",
  "..KAAAAAAK..",
  "..KAFFFFAK..",
  "..KFKFFKFK..",
  "..KFFFFFFK..",
  "...KFFFFK...",
  "....KKKK....",
  "..KKAAAAKK..",
  ".KAAAAAAAAK.",
  ".KFKAAAAKFK.",
  ".KFKAAAAKFK.",
  "..KDDDDDDK..",
  "..KDDKKDDK..",
  "..KDK..KDK..",
  ".KKK....KKK.",
] as const;

const EVE = [
  "...KKKKKK...",
  "..KEEEEEEK..",
  ".KEEEEEEEEK.",
  ".KEEKKKKEEK.",
  ".KEKWKKWKEK.",
  ".KEKKKKKKEK.",
  "..KEEKKEEK..",
  "..KEEEEEEK..",
  ".KEEEEEEEEK.",
  "KEEEEEEEEEEK",
  "KEKEEEEEEKEK",
  "KEKEEEEEEKEK",
  ".K.KEEEEK.K.",
  "...KEEEEK...",
  "...KEKKEK...",
  "..KKK..KKK..",
] as const;

const MAGNIFIER = [
  ".KKK.",
  "KWWWK",
  "KWWWK",
  "KWWWK",
  ".KKKK",
  "....K",
] as const;

const PHOTON = [
  ".pPp.",
  "pPWPp",
  "PWWWP",
  "pPWPp",
  ".pPp.",
] as const;

const SMOKE = [
  ".GGGG.",
  "GWWWWG",
  "GWWWWG",
  ".GWWG.",
  "..GG..",
] as const;

const ENVELOPE = [
  "KKKKKKKKK",
  "KWKWWWKWK",
  "KWWKWKWWK",
  "KWWWKWWWK",
  "KWWWWWWWK",
  "KKKKKKKKK",
] as const;

const EVE_PHOTON = { P: "var(--tk-actor-eve)", p: "var(--tk-state-danger)" };

// ---------- 動畫小工具 ----------

/** 換 key 的那一刻記下時間;同一個 key 之後的重畫都拿到同一個值(延遲才不會一直變) */
export function useStamp(key: string | null): number {
  const ref = useRef<{ key: string | null; t: number }>({ key: null, t: 0 });
  if (ref.current.key !== key) ref.current = { key, t: Date.now() };
  return ref.current.t;
}

const ms = (n: number) => `${Math.max(0, Math.round(n))}ms`;

/** from → to,一格一格地走;delay 前看不到、到終點(hideEnd)就消失 */
function Mover({ from, to, delay, dur, steps = 10, hideEnd = true, children }: {
  from: [number, number]; to: [number, number]; delay: number; dur: number; steps?: number;
  hideEnd?: boolean; children: ReactNode;
}) {
  const style = {
    "--dx": `${to[0] - from[0]}px`, "--dy": `${to[1] - from[1]}px`,
    animation: `px-move ${ms(dur)} steps(${steps}) ${ms(delay)} both`
      + (hideEnd ? `, px-hide 1ms linear ${ms(delay + dur)} both` : ""),
  } as CSSProperties;
  return (
    <g transform={`translate(${from[0]} ${from[1]})`} className="px-transient">
      <g className="px-a" style={{ animation: `px-show 1ms linear ${ms(delay)} both` }}>
        <g className="px-a" style={style}>{children}</g>
      </g>
    </g>
  );
}

/** delay 之後才出現(跳一下),之後一直留著 */
function PopIn({ delay, children }: { delay: number; children: ReactNode }) {
  return <g className="px-a" style={{ animation: `px-pop 300ms steps(3) ${ms(delay)} both` }}>{children}</g>;
}

function Smoke({ x, y, delay }: { x: number; y: number; delay: number }) {
  return (
    <g transform={`translate(${x} ${y})`} className="px-transient">
      {[0, 1, 2, 3].map((i) => (
        <g key={i} className="px-a"
           style={{ "--dx": `${i % 2 ? 6 : -3}px`, animation: `px-smoke 1100ms steps(8) ${ms(delay + i * 200)} both` } as CSSProperties}>
          <Sprite map={SMOKE} x={-3} y={-3} />
        </g>
      ))}
    </g>
  );
}

function Photon({ x = 0, y = 0, eve = false }: { x?: number; y?: number; eve?: boolean }) {
  return <Sprite map={PHOTON} x={x - 2} y={y - 2} colors={eve ? EVE_PHOTON : undefined} />;
}

function BitTile({ x, y, bit, chain }: { x: number; y: number; bit: Bit | null; chain: string | null }) {
  const edge = chain === "KEY" ? "var(--tk-chain-key)" : chain === "CHECK" ? "var(--tk-chain-check)" : "var(--px-mid)";
  return (
    <g>
      <rect x={x} y={y} width={9} height={9} fill="var(--px-ink)" />
      <rect x={x + 1} y={y + 1} width={7} height={7} fill={edge} />
      <rect x={x + 2} y={y + 2} width={5} height={5} fill="var(--px-ink)" />
      {!useContext(NoText) && (
        <text className="px-en" x={x + 4.5} y={y + 6.6} fontSize={4.5} textAnchor="middle" fill="var(--px-light)">
          {bit ?? "?"}
        </text>
      )}
    </g>
  );
}

// ---------- 背景 ----------

function Backdrop({ w, h, ground }: { w: number; h: number; ground: number }) {
  // 固定的星星位置(簡單 LCG,每次畫都一樣)
  const stars: [number, number][] = [];
  let seed = 7;
  for (let i = 0; i < Math.floor(w / 9); i++) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const sx = seed % w;
    seed = (seed * 1103515245 + 12345) % 2147483648;
    stars.push([sx, 3 + (seed % Math.max(1, ground - 40))]);
  }
  return (
    <g>
      <rect x={0} y={0} width={w} height={h} fill="var(--px-sky)" />
      <rect x={0} y={ground - 26} width={w} height={26} fill="var(--px-sky-2)" />
      {stars.map(([sx, sy], i) => <rect key={i} x={sx} y={sy} width={1} height={1} fill="var(--px-star)" />)}
      <rect x={0} y={ground} width={w} height={h - ground} fill="var(--px-ground)" />
      <rect x={0} y={ground} width={w} height={1} fill="var(--px-mid)" />
      {Array.from({ length: Math.ceil(w / 8) }, (_, i) => (
        <rect key={i} x={i * 8 + (i % 2) * 4} y={ground + 4} width={1} height={2} fill="var(--px-ground-2)" />
      ))}
    </g>
  );
}

// ---------- 建築 ----------

/** 電腦(CRT)+ 人。x 是電腦左上角;螢幕兩行字 */
function Computer({ x, y, lines, tone, busyKey, side }: {
  x: number; y: number; lines: string[]; tone: "default" | "ok" | "danger"; busyKey: string | null; side: Side;
}) {
  const fg = tone === "ok" ? "var(--tk-state-ok)" : tone === "danger" ? "var(--tk-state-danger)" : "var(--px-screen-fg)";
  return (
    <g>
      {/* 人站在電腦外側 */}
      <Sprite map={PERSON} x={side === "alice" ? x - 14 : x + 38} y={y + 16} />
      <rect x={x} y={y} width={36} height={25} fill="var(--px-ink)" />
      <rect x={x + 1} y={y + 1} width={34} height={23} fill="var(--px-mid)" />
      <rect x={x + 3} y={y + 3} width={30} height={17} fill="var(--px-ink)" />
      <rect x={x + 4} y={y + 4} width={28} height={15} fill="var(--px-screen)" />
      <g key={busyKey ?? "idle"} className="px-a" style={busyKey ? { animation: "px-blink 160ms steps(1) 0ms 4" } : undefined}>
        {!useContext(NoText) && lines.slice(0, 2).map((t, i) => (
          <text key={i} className="px-en" x={x + 6} y={y + 10 + i * 7} fontSize={4.5} fill={fg}>{t}</text>
        ))}
      </g>
      <rect x={x + 28} y={y + 21} width={3} height={2} fill="var(--px-actor)" />
      <rect x={x + 14} y={y + 25} width={8} height={4} fill="var(--px-dark)" />
      <rect x={x + 8} y={y + 29} width={20} height={3} fill="var(--px-ink)" />
      <rect x={x + 9} y={y + 29} width={18} height={2} fill="var(--px-mid)" />
    </g>
  );
}

/** 工廠:磚牆 + 鋸齒屋頂 + 煙囪;sign 是招牌,gate 是牆上的小牌子(閘)。flip:Bob 的鏡像(門換邊) */
function Factory({ x, y, sign, gate, busyKey, busyDelay, flip }: {
  x: number; y: number; sign: string; gate: string | null; busyKey: string | null; busyDelay: number; flip: boolean;
}) {
  // 工廠內部座標(寬 52)→ 鏡像
  const F = (dx: number, wd = 0) => x + (flip ? 52 - dx - wd : dx);
  const shake = busyKey ? { animation: `px-shake 90ms steps(2) ${ms(busyDelay)} 7` } : undefined;
  return (
    <g>
      {busyKey && <Smoke key={busyKey} x={F(11)} y={y - 22} delay={busyDelay} />}
      <g key={busyKey ?? "idle"} className="px-a" style={shake}>
        {/* 煙囪 */}
        <rect x={F(7, 8)} y={y - 20} width={8} height={14} fill="var(--px-ink)" />
        <rect x={F(8, 6)} y={y - 19} width={6} height={13} fill="var(--px-brick-dark)" />
        <rect x={F(6, 10)} y={y - 21} width={10} height={3} fill="var(--px-ink)" />
        {/* 鋸齒屋頂 */}
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <rect x={F(18 + i * 8, 2)} y={y - 6} width={2} height={6} fill="var(--px-ink)" />
            <rect x={F(20 + i * 8, 2)} y={y - 4} width={2} height={4} fill="var(--px-roof)" />
            <rect x={F(22 + i * 8, 4)} y={y - 2} width={4} height={2} fill="var(--px-roof)" />
          </g>
        ))}
        <rect x={x} y={y} width={52} height={26} fill="var(--px-ink)" />
        <rect x={x + 1} y={y + 1} width={50} height={25} fill="var(--px-brick)" />
        {/* 磚縫 */}
        {[5, 10, 15, 20].map((dy) => <rect key={dy} x={x + 1} y={y + dy} width={50} height={1} fill="var(--px-brick-dark)" />)}
        {/* 招牌 */}
        <rect x={x + 4} y={y + 2} width={44} height={11} fill="var(--px-ink)" />
        <rect x={x + 5} y={y + 3} width={42} height={9} fill="var(--px-light)" />
        {!useContext(NoText) && <text x={x + 26} y={y + 10.4} fontSize={7} textAnchor="middle" fill="var(--px-ink)">{sign}</text>}
        {/* 窗(運轉時閃) */}
        <g className="px-a" style={busyKey ? { animation: `px-blink 220ms steps(1) ${ms(busyDelay)} 4` } : undefined}>
          {[9, 19].map((dx) => (
            <g key={dx}>
              <rect x={F(dx, 8)} y={y + 15} width={8} height={7} fill="var(--px-ink)" />
              <rect x={F(dx + 1, 6)} y={y + 16} width={6} height={5} fill={busyKey ? "var(--px-window)" : "var(--px-dark)"} />
            </g>
          ))}
        </g>
        {/* 輸送帶那一側的門(下)、光纖那一側的門(上) */}
        <rect x={F(0, 6)} y={y + 16} width={6} height={10} fill="var(--px-ink)" />
        <rect x={F(46, 6)} y={y + 6} width={6} height={9} fill="var(--px-ink)" />
        {/* 閘的小牌子 */}
        {gate && (
          <g>
            <rect x={F(29, 16)} y={y + 15} width={16} height={9} fill="var(--px-ink)" />
            <rect x={F(30, 14)} y={y + 16} width={14} height={7} fill="var(--px-window)" />
            {!useContext(NoText) && <text x={F(29, 16) + 8} y={y + 21.6} fontSize={5.5} textAnchor="middle" fill="var(--px-ink)">{gate}</text>}
          </g>
        )}
      </g>
    </g>
  );
}

/** 輸送帶;active 時條紋往 dir 方向跑 */
function Belt({ x1, x2, y, activeKey, dir, delay }: {
  x1: number; x2: number; y: number; activeKey: string | null; dir: 1 | -1; delay: number;
}) {
  const w = x2 - x1;
  return (
    <g>
      <rect x={x1} y={y} width={w} height={5} fill="var(--px-ink)" />
      <rect x={x1} y={y + 1} width={w} height={3} fill="var(--px-belt)" />
      <svg x={x1} y={y + 1} width={w} height={3} overflow="hidden">
        <g key={activeKey ?? "idle"} className="px-a"
           style={activeKey ? { "--dx": `${dir * 8}px`, animation: `px-belt 160ms steps(4) ${ms(delay)} 5` } as CSSProperties : undefined}>
          {Array.from({ length: Math.ceil(w / 8) + 2 }, (_, i) => (
            <rect key={i} x={(i - 1) * 8} y={0} width={3} height={3} fill="var(--px-dark)" />
          ))}
        </g>
      </svg>
      {[x1 + 2, x2 - 4].map((wx) => <rect key={wx} x={wx} y={y + 5} width={2} height={2} fill="var(--px-ink)" />)}
    </g>
  );
}

/** 光纖(量子通道):粗管線 */
function Fiber({ x1, x2, y }: { x1: number; x2: number; y: number }) {
  return (
    <g>
      <rect x={x1} y={y - 2} width={x2 - x1} height={5} fill="var(--px-ink)" />
      <rect x={x1} y={y - 1} width={x2 - x1} height={3} fill="var(--px-wire)" />
      <rect x={x1} y={y} width={x2 - x1} height={1} fill="var(--px-photon-glow)" opacity={0.35} />
    </g>
  );
}

/** 古典通道:埋在地下的線 */
function Wire({ x1, x2, y }: { x1: number; x2: number; y: number }) {
  return (
    <g>
      <rect x={x1} y={y} width={x2 - x1} height={2} fill="var(--px-wire)" />
      {Array.from({ length: Math.floor((x2 - x1) / 12) }, (_, i) => (
        <rect key={i} x={x1 + 6 + i * 12} y={y - 1} width={1} height={4} fill="var(--px-dark)" />
      ))}
    </g>
  );
}

// ---------- 一個站(Alice 或 Bob) ----------

/** 一段要演的事;換 key 就重播 */
export interface StationBeat {
  key: string;
  /** prep:Alice 製備送出;recv:Bob 收光子、套閘、測量;decode:Alice 測量自己的 qA、解碼 */
  kind: "prep" | "recv" | "decode";
  gate: string | null;
  bits: (Bit | null)[] | null;
  chain: string | null;
  /** 整段往後延(監控畫面:等光子飛過通道) */
  delay?: number;
}

/** 古典通道上的一則公開訊息:summary 是伺服器給的摘要,content 是公開串流裡本來就有的內容(沒有就 null) */
export interface MailBeat { key: string; from: Side; summary: string; content: string | null }

/** 飛行時間(ms):單站畫面 / 監控畫面 */
export const MAIL_FLY = { station: 1000, monitor: 1300 };

/** 畫面上方的字幕框:誰寄給誰、寄了什麼;信封到了才亮出內容 */
function MailCaption({ cx, w, mail, arrive }: { cx: number; w: number; mail: MailBeat; arrive: number }) {
  const to: Side = mail.from === "alice" ? "bob" : "alice";
  const x = cx - w / 2;
  const h = mail.content ? 23 : 14;
  return (
    <g key={mail.key}>
      <PopIn delay={0}>
        <rect x={x} y={3} width={w} height={h} fill="var(--px-ink)" />
        <rect x={x + 1} y={4} width={w - 2} height={h - 2} fill="var(--px-sky-2)" />
        <rect x={x + 1} y={4} width={w - 2} height={1} fill="var(--px-mid)" />
        <Sprite map={ENVELOPE} x={x + 4} y={6} />
        <text x={x + 16} y={11.5} fontSize={6.5}>
          <tspan fill={`var(--tk-actor-${mail.from})`}>{S.role[mail.from]}</tspan>
          <tspan fill="var(--px-mid)" dx={3}>→</tspan>
          <tspan fill={`var(--tk-actor-${to})`} dx={3}>{S.role[to]}</tspan>
          <tspan fill="var(--px-light)" dx={6}>{mail.summary}</tspan>
        </text>
      </PopIn>
      {mail.content && (
        <PopIn delay={arrive}>
          <text className="px-en" x={cx} y={21.5} fontSize={5.5} textAnchor="middle" fill="var(--px-photon)">{mail.content}</text>
        </PopIn>
      )}
    </g>
  );
}

/** 一個站在本地座標的版面(以 Alice 為準,Bob 左右鏡像) */
/** 投影用:場景裡的小字不畫(MonitorScene noText) */
const NoText = createContext(false);

const L = {
  ground: 80, wireY: 90,
  pc: 20, pcY: 48,          // 電腦左上角
  belt1: 58, belt2: 88,     // 輸送帶
  fac: 90, facY: 54,        // 工廠左上角(寬 52)
  port: 142, fiberY: 64,    // 工廠右門 = 光纖起點
  width: 150,               // 站本身最少要這麼寬
};

/** 站的時間表(ms,乘上 tempo) */
const T = {
  prepPhoton: 450, prepMove: 650, prepOut: 700,
  recvIn: 550, recvWork: 650, recvBits: 600,
  decodeWork: 500,
};

function Station({ side, ox, w, beat, lines, tone, tempo = 1 }: {
  side: Side; ox: number; w: number; beat: StationBeat | null; lines: string[];
  tone: "default" | "ok" | "danger"; tempo?: number;
}) {
  // 本地 x → 場景 x(Bob 鏡像)。寬度 wd 的方塊要傳 wd 才能對齊
  const X = (x: number, wd = 0) => ox + (side === "alice" ? x : w - x - wd);
  const k = tempo;
  const d0 = beat?.delay ?? 0;
  const pcCenter = X(L.pc + 18);
  const tileY = L.pcY - 12;
  const tiles = (bits: (Bit | null)[] | null, chain: string | null) => (bits ?? [null, null]).slice(0, 4).map((b, i, arr) => (
    <BitTile key={i} x={pcCenter - (arr.length * 11) / 2 + i * 11 + 1} y={tileY} bit={b} chain={chain} />
  ));

  let anim: ReactNode = null;
  let facBusy: { key: string; delay: number } | null = null;
  let beltBusy: { key: string; delay: number } | null = null;
  let pcBusy: string | null = null;

  if (beat?.kind === "prep") {
    const tp = d0 + T.prepPhoton * k;
    facBusy = { key: beat.key, delay: d0 };
    beltBusy = { key: beat.key, delay: tp };
    pcBusy = null;
    anim = (
      <g key={beat.key}>
        {/* qA1、qA2:從左門上輸送帶進電腦 */}
        {[0, 1].map((i) => (
          <Mover key={`a${i}`} from={[X(L.fac + 2), L.fiberY + 8]} to={[X(L.belt1 - 2), L.fiberY + 8]}
                 delay={tp + i * 140 * k} dur={T.prepMove * k} steps={10}><Photon /></Mover>
        ))}
        {/* qB1、qB2:從右門進光纖、往畫面邊緣飛 */}
        {[0, 1].map((i) => (
          <Mover key={`b${i}`} from={[X(L.port), L.fiberY]} to={[X(w), L.fiberY]}
                 delay={tp + i * 140 * k} dur={T.prepOut * k} steps={12}><Photon /></Mover>
        ))}
      </g>
    );
  } else if (beat?.kind === "recv") {
    const tw = d0 + T.recvIn * k;
    const tb = tw + T.recvWork * k;
    facBusy = { key: beat.key, delay: tw };
    beltBusy = { key: beat.key, delay: tb };
    anim = (
      <g key={beat.key}>
        {[0, 1].map((i) => (
          <Mover key={`b${i}`} from={[X(w), L.fiberY]} to={[X(L.port), L.fiberY]}
                 delay={d0 + i * 140 * k} dur={T.recvIn * k - 140 * k} steps={10}><Photon /></Mover>
        ))}
        {/* 測量結果變成位元方塊,沿輸送帶送到電腦 */}
        <Mover from={[X(L.fac + 2), L.fiberY + 4]} to={[X(L.belt1 - 2), L.fiberY + 4]} delay={tb} dur={T.recvBits * k} steps={10}>
          <g transform="translate(-10 0)">{(beat.bits ?? [null, null]).slice(0, 2).map((b, i) => (
            <BitTile key={i} x={i * 10} y={0} bit={b} chain={beat.chain} />
          ))}</g>
        </Mover>
        <PopIn delay={tb + T.recvBits * k}>{tiles(beat.bits, beat.chain)}</PopIn>
      </g>
    );
  } else if (beat?.kind === "decode") {
    pcBusy = beat.key;
    anim = (
      <g key={beat.key}>
        {/* 留著的 qA 從電腦冒出來、塌縮成位元 */}
        {[0, 1].map((i) => (
          <Mover key={i} from={[pcCenter - 4 + i * 8, L.pcY + 8]} to={[pcCenter - 4 + i * 8, tileY + 4]}
                 delay={d0 + i * 100 * k} dur={T.decodeWork * k} steps={6}><Photon /></Mover>
        ))}
        <PopIn delay={d0 + (T.decodeWork + 120) * k}>{tiles(beat.bits, beat.chain)}</PopIn>
      </g>
    );
  }

  const gate = beat && beat.kind !== "decode" ? (beat.gate ?? S.px.privateGate) : null;
  return (
    <g style={{ "--px-actor": `var(--tk-actor-${side})` } as CSSProperties}>
      <Belt x1={X(L.belt1, L.belt2 - L.belt1)} x2={X(L.belt1, L.belt2 - L.belt1) + (L.belt2 - L.belt1)} y={L.fiberY + 11}
            activeKey={beltBusy?.key ?? null} dir={side === "alice" ? -1 : 1} delay={beltBusy?.delay ?? 0} />
      <Factory x={X(L.fac, 52)} y={L.facY} sign={side === "alice" ? S.px.factoryAlice : S.px.factoryBob}
               gate={gate} flip={side === "bob"} busyKey={facBusy?.key ?? null} busyDelay={facBusy?.delay ?? 0} />
      <Computer x={X(L.pc, 36)} y={L.pcY} lines={lines} tone={tone} busyKey={pcBusy} side={side} />
      {anim}
    </g>
  );
}

// ---------- 單站畫面(Alice / Bob 下半部) ----------

export function StationScene({ side, beat, mail, lines, tone = "default" }: {
  side: Side; beat: StationBeat | null; mail: MailBeat | null; lines: string[]; tone?: "default" | "ok" | "danger";
}) {
  const W = 300, H = 100;
  const pcX = side === "alice" ? L.pc + 18 : W - L.pc - 18;
  const edge = side === "alice" ? W : 0;
  return (
    <svg className="px-scene h-full w-full" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img"
         aria-label={side === "alice" ? S.px.factoryAlice : S.px.factoryBob}>
      <Backdrop w={W} h={H} ground={L.ground} />
      <Fiber x1={side === "alice" ? L.port : 0} x2={side === "alice" ? W : W - L.port} y={L.fiberY} />
      <text x={side === "alice" ? W - 4 : 4} y={L.fiberY - 6} fontSize={7} textAnchor={side === "alice" ? "end" : "start"}
            fill="var(--px-photon)">{side === "alice" ? S.px.toChannel : S.px.fromChannel}</text>
      <Wire x1={Math.min(pcX, edge)} x2={Math.max(pcX, edge)} y={L.wireY} />
      <rect x={pcX - 1} y={L.pcY + 32} width={2} height={L.wireY - L.pcY - 32} fill="var(--px-wire)" />
      <text x={side === "alice" ? W - 4 : 4} y={L.wireY + 8} fontSize={6} textAnchor={side === "alice" ? "end" : "start"}
            fill="var(--px-mid)">{S.px.classical}</text>
      <Station side={side} ox={0} w={W} beat={beat} lines={lines} tone={tone} />
      {mail && (<>
        <Mover key={mail.key} from={[mail.from === side ? pcX : edge, L.wireY - 2]} to={[mail.from === side ? edge : pcX, L.wireY - 2]}
               delay={0} dur={MAIL_FLY.station} steps={14}>
          <Sprite map={ENVELOPE} x={-4} y={-3} />
        </Mover>
        <MailCaption mail={mail} cx={W / 2} w={190} arrive={MAIL_FLY.station} />
      </>)}
    </svg>
  );
}

// ---------- 監控畫面:Alice | 通道 | Bob ----------

export interface ChannelBeat {
  key: string;
  /** Eve 這一輪做了什麼;null = 還沒決定(光子停在 Eve 面前等) */
  action: "pass" | "measure_resend" | "block" | null;
  /** 光子進通道的時間(相對 beat 開始) */
  delay: number;
  /** Eve 決定之後,第二段要再等多久(由呼叫端凍結) */
  leg2Delay: number | null;
}

export const MONITOR_TEMPO = 0.8;
/** 監控畫面:光子在 Alice 站走到通道入口的時間、通道每一段的時間 */
export const MON = { enter: (T.prepPhoton + T.prepOut) * MONITOR_TEMPO, leg: 450 };

export function MonitorScene({ alice, bob, channel, mail, aliceLines, bobLines, tone = "default", eveOn, noText = false }: {
  alice: StationBeat | null; bob: StationBeat | null; channel: ChannelBeat | null; mail: MailBeat | null;
  aliceLines: string[]; bobLines: string[]; tone?: "default" | "ok" | "danger"; eveOn: boolean;
  /** 投影用:場景裡的小字全部不畫(字放大到 30px 會撐破方塊),標籤由外面的 HTML 畫 */
  noText?: boolean;
}) {
  const SW = L.width, CW = 120;
  const W = SW * 2 + CW, H = 100;
  const c1 = SW, c2 = SW + CW, mid = SW + CW / 2;
  const aPc = L.pc + 18, bPc = W - L.pc - 18;
  const act = channel?.action ?? null;
  const tapped = act === "measure_resend" || act === "block";
  return (
    <NoText.Provider value={noText}>
    <svg className="px-scene h-full w-full" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img"
         aria-label={S.px.monitor}>
      <Backdrop w={W} h={H} ground={L.ground} />
      {/* 量子通道:兩個工廠之間的光纖 */}
      <Fiber x1={L.port} x2={W - L.port} y={L.fiberY} />
      {!noText && <text x={c1 + 4} y={L.fiberY + 10} fontSize={7} fill="var(--px-photon)">{S.px.quantum}</text>}
      {/* Eve 站在通道正中間 */}
      <g opacity={eveOn ? 1 : 0.35}>
        <rect x={mid - 9} y={L.fiberY - 4} width={18} height={2} fill="var(--px-dark)" />
        <g key={channel && tapped ? `${channel.key}-eve` : "eve"} className="px-a"
           style={channel && tapped && channel.leg2Delay !== null
             ? { animation: `px-jump 200ms steps(2) ${ms(channel.leg2Delay - 300)} 3` } : undefined}>
          <Sprite map={EVE} x={mid - 6} y={L.fiberY - 21} />
          {act === "measure_resend" && <Sprite map={MAGNIFIER} x={mid + 5} y={L.fiberY - 13} />}
        </g>
        {!noText && <text x={mid} y={L.fiberY - 25} fontSize={6} textAnchor="middle" fill="var(--tk-actor-eve)">Eve</text>}
      </g>
      {/* 古典通道:兩台電腦之間 */}
      <Wire x1={aPc} x2={bPc} y={L.wireY} />
      <rect x={aPc - 1} y={L.pcY + 32} width={2} height={L.wireY - L.pcY - 32} fill="var(--px-wire)" />
      <rect x={bPc - 1} y={L.pcY + 32} width={2} height={L.wireY - L.pcY - 32} fill="var(--px-wire)" />
      {!noText && <text x={mid} y={L.wireY + 8} fontSize={6} textAnchor="middle" fill="var(--px-mid)">{S.px.classical}</text>}

      <Station side="alice" ox={0} w={SW} beat={alice} lines={aliceLines} tone={tone} tempo={MONITOR_TEMPO} />
      <Station side="bob" ox={c2} w={SW} beat={bob} lines={bobLines} tone={tone} tempo={MONITOR_TEMPO} />

      {channel && (
        <g key={channel.key}>
          {/* 第一段:入口 → Eve 面前;Eve 還沒決定就停在那裡 */}
          <g className="px-a" style={channel.leg2Delay !== null
            ? { animation: `px-hide 1ms linear ${ms(channel.leg2Delay)} both` } : undefined}>
            {[0, 1].map((i) => (
              <Mover key={i} from={[c1 + i * 7, L.fiberY]} to={[mid - 16 + i * 7, L.fiberY]}
                     delay={channel.delay} dur={MON.leg} steps={8} hideEnd={false}><Photon /></Mover>
            ))}
          </g>
          {/* 第二段:放行 → 原樣過去;測量重送 → 換成 Eve 重送的(紅);丟棄 → 炸掉 */}
          {channel.leg2Delay !== null && act !== "block" && [0, 1].map((i) => (
            <Mover key={`${act}${i}`} from={[mid + 8 + i * 7, L.fiberY]} to={[c2 + i * 7, L.fiberY]}
                   delay={channel.leg2Delay! + i * 60} dur={MON.leg} steps={8}><Photon eve={act === "measure_resend"} /></Mover>
          ))}
          {channel.leg2Delay !== null && act === "block" && (
            <g transform={`translate(${mid - 12} ${L.fiberY})`} className="px-transient">
              <g className="px-a" style={{ animation: `px-burst 500ms steps(5) ${ms(channel.leg2Delay)} both` }}>
                <Sprite map={PHOTON} x={-2} y={-2} colors={EVE_PHOTON} />
              </g>
            </g>
          )}
        </g>
      )}

      {mail && (<>
        <Mover key={mail.key} from={[mail.from === "alice" ? aPc : bPc, L.wireY - 2]} to={[mail.from === "alice" ? bPc : aPc, L.wireY - 2]}
               delay={0} dur={MAIL_FLY.monitor} steps={20}>
          <Sprite map={ENVELOPE} x={-4} y={-3} />
        </Mover>
        {!noText && <MailCaption mail={mail} cx={mid} w={200} arrive={MAIL_FLY.monitor} />}
      </>)}
    </svg>
    </NoText.Provider>
  );
}
