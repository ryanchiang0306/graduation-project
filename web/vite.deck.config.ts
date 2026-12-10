import { readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

// 開場簡報的獨立建置:npm run build:deck → repo 根目錄的 deck/(index.html + assets/)。
// 純靜態、全部相對路徑、不連任何伺服器:可以放 GitHub Pages,也可以直接雙擊 deck/index.html。
const OUT = process.env.DECK_OUT ?? resolve(import.meta.dirname, "../deck");
// 簡報畫面上會出現的字都在這幾個檔案裡;用來挑出需要的中文字型分片
const TEXT_SOURCES = ["src/ui/strings.ts", "src/deck/IntroDeck.tsx", "src/deck/deckFx.tsx", "src/deck/ProtocolSlides.tsx"];

/** `U+4e00-4eff,U+5??,U+3401` → 判斷 used 裡有沒有任何一個字落在裡面 */
function rangeHits(range: string, used: Set<number>): boolean {
  for (const part of range.split(",")) {
    const m = /U\+([0-9a-f?]+)(?:-([0-9a-f]+))?/i.exec(part.trim());
    if (!m) return true; // 看不懂就保留
    const lo = parseInt(m[1].replace(/\?/g, "0"), 16);
    const hi = m[2] ? parseInt(m[2], 16) : parseInt(m[1].replace(/\?/g, "f"), 16);
    if (hi - lo < 4096) { for (let c = lo; c <= hi; c++) if (used.has(c)) return true; }
    else { for (const c of used) if (c >= lo && c <= hi) return true; }
  }
  return false;
}

/**
 * 建置完再整理一次輸出:
 * 1. 中文字型(Noto Sans TC)切成上百個分片,只留簡報用得到的字所在的分片,其餘 @font-face 與字型檔刪掉
 * 2. JS 直接寫進 HTML、拿掉 crossorigin:用 file:// 直接開也能跑(瀏覽器不讓 file:// 載入外部 module)
 * 3. deck.html 改名成 index.html
 */
function standaloneDeck(): Plugin {
  return {
    name: "standalone-deck",
    apply: "build",
    closeBundle() {
      const used = new Set<number>();
      for (let c = 0x20; c < 0x7f; c++) used.add(c);
      for (const f of TEXT_SOURCES) {
        for (const ch of readFileSync(resolve(import.meta.dirname, f), "utf8")) used.add(ch.codePointAt(0)!);
      }
      const assets = join(OUT, "assets");
      const files = readdirSync(assets);

      let cssAll = "";
      for (const f of files.filter((x) => x.endsWith(".css"))) {
        const css = readFileSync(join(assets, f), "utf8").replace(/@font-face\s*\{[^}]*\}/g, (block) => {
          const r = /unicode-range:([^;}]+)/.exec(block);
          return !r || rangeHits(r[1], used) ? block : "";
        // 現在的瀏覽器都吃 woff2,舊格式 woff 不用再帶一份
        }).replace(/,\s*url\([^)]*\.woff\)\s*format\(["']woff["']\)/g, "");
        writeFileSync(join(assets, f), css);
        cssAll += css;
      }
      let dropped = 0;
      for (const f of files.filter((x) => /\.(woff2?|ttf|otf)$/.test(x))) {
        if (!cssAll.includes(f)) { rmSync(join(assets, f)); dropped++; }
      }

      let html = readFileSync(join(OUT, "deck.html"), "utf8");
      html = html.replace(/<script type="module"[^>]*\bsrc="([^"]+)"[^>]*><\/script>/g, (_tag, src: string) => {
        const file = join(assets, basename(src));
        const code = readFileSync(file, "utf8").replace(/<\/script/gi, "<\\/script");
        rmSync(file);
        return `<script type="module">${code}</script>`;
      });
      html = html.replace(/<link rel="modulepreload"[^>]*>\s*/g, "").replace(/ crossorigin(="[^"]*")?/g, "");
      writeFileSync(join(OUT, "deck.html"), html);
      renameSync(join(OUT, "deck.html"), join(OUT, "index.html"));
      console.log(`standalone-deck: 刪掉 ${dropped} 個用不到的字型檔,JS 已寫進 index.html`);
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss(), standaloneDeck()],
  // JS 會被寫進 index.html,從 JS 引用的圖檔要改成相對 index.html 的路徑(不然少一層 assets/)
  experimental: { renderBuiltUrl: (file, { hostType }) => (hostType === "js" ? "./" + file : { relative: true }) },
  build: {
    outDir: OUT,
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: { input: resolve(import.meta.dirname, "deck.html") },
  },
});
