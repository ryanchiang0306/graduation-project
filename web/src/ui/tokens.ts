/**
 * 設計 tokens — 唯一來源(docs/20-ui-guide.md §1)。
 * 元件不准寫死顏色、字級、間距、圓角、陰影;一律透過 Tailwind 的 token class
 * (例如 bg-bg-panel、text-actor-alice)或 tokenVar() 取用。
 * applyTokens() 把這裡的值寫成 CSS 變數,index.css 的 @theme 只做名稱對應、不放數值。
 */

type Palette = {
  "bg-base": string; "bg-panel": string; "bg-raised": string;
  "fg-primary": string; "fg-muted": string; "fg-faint": string;
  accent: string;
  "chain-key": string; "chain-check": string;
  "actor-alice": string; "actor-bob": string; "actor-eve": string;
  "state-ok": string; "state-warn": string; "state-danger": string;
  "amp-pos": string; "amp-neg": string;
  line: string;
  /** 主色漸層的第二色(藍 → 紫),只用在按鈕、標題重點字、選中的高光 */
  "accent-2": string;
};

/*
 * 風格:深藍玻璃卡片(參考 ui-ux-pro-max 的 digital-banking 示範:海軍藍漸層底、
 * 白 8% 半透明卡片 + 白 10% 細邊、大圓角、藍色漸層主按鈕、藍紫光暈)。
 * 文字對比:深色主題三層背景都 ≥ 4.5:1。accent 是藍色,所以 Bob 改用天青色避免撞色。
 */
export const themes: Record<"dark" | "light", Palette> = {
  // 深色為主(投影機環境)
  dark: {
    "bg-base": "#0a1628", "bg-panel": "#16253c", "bg-raised": "#1f3150",
    "fg-primary": "#f1f5fb", "fg-muted": "#a3b3c9", "fg-faint": "#8f9fb8",
    accent: "#5b9cff", "accent-2": "#8b7cf6",
    "chain-key": "#ffb547", "chain-check": "#a3e635",
    "actor-alice": "#ff7ab6", "actor-bob": "#4cc9f0", "actor-eve": "#b98cff",
    "state-ok": "#3ddc84", "state-warn": "#ffd166", "state-danger": "#ff6b7a",
    "amp-pos": "#5b9cff", "amp-neg": "#ff8a5c",
    line: "#2a3b57",
  },
  light: {
    "bg-base": "#f3f6fb", "bg-panel": "#ffffff", "bg-raised": "#e8edf6",
    "fg-primary": "#0f1424", "fg-muted": "#4a5570", "fg-faint": "#5e6984",
    accent: "#0052cc", "accent-2": "#6554c0",
    "chain-key": "#8a5700", "chain-check": "#44700d",
    "actor-alice": "#c2185b", "actor-bob": "#0b6e99", "actor-eve": "#7b3fd1",
    "state-ok": "#0f7a38", "state-warn": "#8a5a00", "state-danger": "#c62828",
    "amp-pos": "#0052cc", "amp-neg": "#b0440f",
    line: "#d3dae7",
  },
};

export const font = {
  // 字體檔隨 bundle 打包(@fontsource),不走 CDN。中文落到系統字體
  display: '"Space Grotesk", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", system-ui, sans-serif',
  sans: '"DM Sans", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", system-ui, sans-serif',
  mono: '"JetBrains Mono", "Cascadia Mono", Consolas, "Microsoft JhengHei", monospace',
  /** 8-bit 場景:英數用 Press Start 2P,中文用俐方體 11 號(Cubic 11);都隨 bundle 打包 */
  pixel: '"Press Start 2P", "Cubic 11", monospace',
  pixelZh: '"Cubic 11", "Press Start 2P", monospace',
};

/** 字級(px)。最小 14。stage 是一般畫面 1.5 倍。 */
export const size = { sm: 14, md: 16, lg: 20, xl: 28, "2xl": 40, "3xl": 56 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, "2xl": 32 } as const;
// 大圓角卡片
export const radius = { sm: 8, md: 12, lg: 20, pill: 999 } as const;
export const shadow = {
  panel: "0 4px 6px -1px rgba(0,0,0,.4), 0 2px 4px -2px rgba(0,0,0,.3)",
  /** 主色光暈:只給「現在的焦點」 */
  glow: "0 0 48px rgba(0,82,204,.35)",
  /** 主按鈕 */
  button: "0 4px 14px rgba(0,82,204,.4)",
} as const;
/** story:一個物理事件的完整演出(塌縮、光子飛行);drama:整場一次的大事件(UI 規則 §4) */
export const motion = { fast: 150, normal: 250, slow: 400, story: 700, drama: 1600 } as const;
/** 每種曲線只對應一種意義:travel = 在空間中移動、settle = 狀態落定、snap = 有彈性的確定感 */
export const ease = {
  travel: "cubic-bezier(0.65, 0, 0.35, 1)",
  settle: "cubic-bezier(0.2, 0.8, 0.2, 1)",
  snap: "cubic-bezier(0.34, 1.56, 0.64, 1)",
} as const;

/**
 * 8-bit 像素場景(PixelScene)的調色盤:夜空、磚牆、螢幕綠光、光子。
 * 只給像素場景用,寫成 --px-*;角色、鏈別、狀態色仍用上面的語意 token。
 */
export const pixel = {
  sky: "#0b1430", "sky-2": "#16224a", star: "#cfd8ff",
  ground: "#2b2f4a", "ground-2": "#1d2036",
  ink: "#05070f", light: "#f4f1e8", mid: "#9aa3b8", dark: "#4a5170",
  brick: "#b4453a", "brick-dark": "#7a2c2a", roof: "#5a6385",
  window: "#ffd84a", screen: "#0f3a2a", "screen-fg": "#5cff9d",
  photon: "#fff27a", "photon-glow": "#ffb547", skin: "#ffc9a3",
  wire: "#6c7699", belt: "#3a3f5c",
} as const;
/** 8-bit 動畫的節拍(ms):一輪的完整演出長度 */
export const pixelBeat = 1800;

export type ColorToken = keyof Palette;

export function tokenVar(name: ColorToken): string {
  return `var(--tk-${name})`;
}

export function applyTokens(theme: "dark" | "light", root: HTMLElement = document.documentElement) {
  for (const [k, v] of Object.entries(themes[theme])) root.style.setProperty(`--tk-${k}`, v);
  root.style.setProperty("--tk-font-display", font.display);
  root.style.setProperty("--tk-font-sans", font.sans);
  root.style.setProperty("--tk-font-mono", font.mono);
  root.style.setProperty("--tk-font-pixel", font.pixel);
  root.style.setProperty("--tk-font-pixel-zh", font.pixelZh);
  for (const [k, v] of Object.entries(pixel)) root.style.setProperty(`--px-${k}`, v);
  for (const [k, v] of Object.entries(size)) root.style.setProperty(`--tk-size-${k}`, `${v}px`);
  for (const [k, v] of Object.entries(space)) root.style.setProperty(`--tk-space-${k}`, `${v}px`);
  for (const [k, v] of Object.entries(radius)) root.style.setProperty(`--tk-radius-${k}`, `${v}px`);
  for (const [k, v] of Object.entries(shadow)) root.style.setProperty(`--tk-shadow-${k}`, v);
  for (const [k, v] of Object.entries(motion)) root.style.setProperty(`--tk-motion-${k}`, `${v}ms`);
  for (const [k, v] of Object.entries(ease)) root.style.setProperty(`--tk-ease-${k}`, v);
  root.dataset.theme = theme;
}

export function pickTheme(): "dark" | "light" {
  const q = new URLSearchParams(window.location.search).get("theme");
  if (q === "light" || q === "dark") return q;
  return "dark";
}

/*
 * 開場簡報的兩種風格(參考「量子影片」風格庫 01 霓虹圖示風、02 論文圖版風)。
 * 只在 IntroDeck 的範圍內覆寫 --tk-* 變數,系統其他畫面不受影響。
 * 角色配色:01 沿用系統(和 Demo 畫面一致);02 依原風格只用黑/骨白/橘,Eve 是唯一的橘。
 */
export type DeckStyle = "neon" | "plate";

const deckPalettes: Record<"neon" | "plateInk", Partial<Palette>> = {
  neon: {
    "bg-base": "#060a14", "bg-panel": "#0c1324", "bg-raised": "#141f38",
    "fg-primary": "#f4f7ff", "fg-muted": "#aab7d4", "fg-faint": "#8391b0",
    accent: "#3a8bff", "accent-2": "#b57bff",
    "state-ok": "#3ddc97", "state-warn": "#ff7a2e", "state-danger": "#ff3b4e",
    line: "#25345a",
  },
  // ink 底、骨白字、signal 橘
  plateInk: {
    "bg-base": "#0a0a0b", "bg-panel": "#131315", "bg-raised": "#1c1c1f",
    "fg-primary": "#eee9df", "fg-muted": "#a29d93", "fg-faint": "#837e75",
    accent: "#ff4d12", "accent-2": "#ff4d12",
    // 只有橘色是強調;次要的警示用灰(ash),避免兩種數據都變橘分不出來
    "state-ok": "#eee9df", "state-warn": "#a29d93", "state-danger": "#ff4d12",
    "actor-alice": "#eee9df", "actor-bob": "#eee9df", "actor-eve": "#ff4d12",
    line: "#3a3936",
  },
};

const deckFonts: Record<DeckStyle, { display: string; sans: string; mono: string; serif: string }> = {
  neon: { display: font.display, sans: font.sans, mono: font.mono, serif: font.display },
  plate: {
    display: '"Archivo", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif',
    sans: '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif',
    mono: '"IBM Plex Mono", "Noto Sans TC", monospace',
    serif: '"Cormorant", "Noto Serif TC", serif',
  },
};

const deckShadows: Record<DeckStyle, { glow: string; panel: string }> = {
  neon: { glow: "0 0 36px rgba(58,139,255,.55)", panel: shadow.panel },
  // 只有橘色可以發光
  plate: { glow: "0 0 18px rgba(255,77,18,.45)", panel: "none" },
};

/** IntroDeck 根節點的 CSS 變數(02 整場都是黑底,不做骨白紙反轉:使用者不要黑白交替) */
export function deckVars(style: DeckStyle): Record<string, string> {
  const pal = style === "neon" ? deckPalettes.neon : deckPalettes.plateInk;
  const vars: Record<string, string> = {};
  for (const [k, v] of Object.entries(pal)) vars[`--tk-${k}`] = v as string;
  const f = deckFonts[style];
  vars["--tk-font-display"] = f.display;
  vars["--tk-font-sans"] = f.sans;
  vars["--tk-font-mono"] = f.mono;
  vars["--deck-font-serif"] = f.serif;
  vars["--tk-shadow-glow"] = deckShadows[style].glow;
  vars["--tk-shadow-panel"] = deckShadows[style].panel;
  if (style === "plate") for (const k of ["sm", "md", "lg"] as const) vars[`--tk-radius-${k}`] = "2px";
  return vars;
}
