# web — 前端

Vite + React + TypeScript + Tailwind。

目前僅有本說明文件；尚無 `package.json`、`src/` 或可啟動前端。以下為預定結構。共用 UI 與 views 由 ryanchiang、LJLiu 共同維護。

```
src/
├─ ui/          ⚠️ 共用設計系統(tokens + 元件)— 改動需對方 review
├─ views/       alice / bob / eve / stage 四個畫面
└─ protocols/   各自的協定畫面
```

## 最高原則

> **畫面差異只能來自資料,不能來自新版面。**

兩個協定使用同一套事件 schema；不同角色只接收其有權取得的資料，共用元件只讀契約列出的欄位。Eve 與 Stage 不得收到私有原始位元、未公開鏈別或 control bit。

## 硬規則

- 不准在協定資料夾寫死顏色,一律用 `ui/tokens.ts`（目前 CI 只對部分 hex 色碼做靜態檢查，完整規則仍需 review）
- 要新元件 → **先加到 `ui/` 並開 PR**,不准在協定資料夾自己造
- 所有文字放 `ui/strings.ts`,不准硬寫在 JSX
- **不走任何 CDN。** 字體、圖示全部打包進 bundle
- 動畫只有兩個:封包飛行、塌縮閃爍

完整規則見 [`../docs/20-ui-guide.md`](../docs/20-ui-guide.md)。
