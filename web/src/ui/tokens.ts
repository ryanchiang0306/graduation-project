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
};

export const themes: Record<"dark" | "light", Palette> = {
  // 深色為主(投影機環境)
  dark: {
    "bg-base": "#0b1020", "bg-panel": "#121a2e", "bg-raised": "#1c2742",
    "fg-primary": "#eef2fa", "fg-muted": "#a9b3c8", "fg-faint": "#6f7a93",
    accent: "#7cc4ff",
    "chain-key": "#f5b942", "chain-check": "#3fd0c0",
    "actor-alice": "#ff7aa8", "actor-bob": "#6ea8ff", "actor-eve": "#c08cff",
    "state-ok": "#3ddc84", "state-warn": "#ffcc4d", "state-danger": "#ff5c5c",
    "amp-pos": "#5ab0ff", "amp-neg": "#ff8a5c",
    line: "#2a3654",
  },
  light: {
    "bg-base": "#f4f6fb", "bg-panel": "#ffffff", "bg-raised": "#e9edf6",
    "fg-primary": "#121826", "fg-muted": "#4a5570", "fg-faint": "#8590a8",
    accent: "#1769c2",
    "chain-key": "#b77800", "chain-check": "#00877a",
    "actor-alice": "#c2185b", "actor-bob": "#1e5bd6", "actor-eve": "#7b3fd1",
    "state-ok": "#13863f", "state-warn": "#a86b00", "state-danger": "#c62828",
    "amp-pos": "#1769c2", "amp-neg": "#c4501a",
    line: "#d3d9e6",
  },
};

export const font = {
  // 本機系統字體堆疊,不走 CDN
  sans: '"Microsoft JhengHei", "PingFang TC", "Noto Sans TC", system-ui, sans-serif',
  mono: 'ui-monospace, "Cascadia Mono", Consolas, "SFMono-Regular", Menlo, monospace',
};

/** 字級(px)。最小 14。stage 是一般畫面 1.5 倍。 */
export const size = { sm: 14, md: 16, lg: 20, xl: 28, "2xl": 40, "3xl": 56 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, "2xl": 32 } as const;
export const radius = { sm: 4, md: 8, lg: 14, pill: 999 } as const;
export const shadow = { panel: "0 1px 2px rgba(0,0,0,.25), 0 8px 24px rgba(0,0,0,.18)" } as const;
export const motion = { fast: 150, normal: 250, slow: 400 } as const;

export type ColorToken = keyof Palette;

export function tokenVar(name: ColorToken): string {
  return `var(--tk-${name})`;
}

export function applyTokens(theme: "dark" | "light", root: HTMLElement = document.documentElement) {
  for (const [k, v] of Object.entries(themes[theme])) root.style.setProperty(`--tk-${k}`, v);
  root.style.setProperty("--tk-font-sans", font.sans);
  root.style.setProperty("--tk-font-mono", font.mono);
  for (const [k, v] of Object.entries(size)) root.style.setProperty(`--tk-size-${k}`, `${v}px`);
  for (const [k, v] of Object.entries(space)) root.style.setProperty(`--tk-space-${k}`, `${v}px`);
  for (const [k, v] of Object.entries(radius)) root.style.setProperty(`--tk-radius-${k}`, `${v}px`);
  root.style.setProperty("--tk-shadow-panel", shadow.panel);
  for (const [k, v] of Object.entries(motion)) root.style.setProperty(`--tk-motion-${k}`, `${v}ms`);
  root.dataset.theme = theme;
}

export function pickTheme(): "dark" | "light" {
  const q = new URLSearchParams(window.location.search).get("theme");
  if (q === "light" || q === "dark") return q;
  return "dark";
}
