# web — 前端

Vite + React + TypeScript + Tailwind。

```
src/
├─ ui/          ⚠️ 共用設計系統(tokens + 元件)— 改動需對方 review
├─ views/       alice / bob / eve / stage 四個畫面
└─ protocols/   各自的協定畫面
```

## 最高原則

> **畫面差異只能來自資料,不能來自新版面。**

兩個協定吃同一份事件串流,共用元件只讀契約列出的欄位。

## 硬規則

- 不准在協定資料夾寫死顏色,一律用 `ui/tokens.ts`(CI 會檢查)
- 要新元件 → **先加到 `ui/` 並開 PR**,不准在協定資料夾自己造
- 所有文字放 `ui/strings.ts`,不准硬寫在 JSX
- **不走任何 CDN。** 字體、圖示全部打包進 bundle
- 動畫只有兩個:封包飛行、塌縮閃爍

完整規則見 [`../docs/20-ui-guide.md`](../docs/20-ui-guide.md)。
