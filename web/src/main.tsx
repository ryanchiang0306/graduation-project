import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
// 字體檔打包進 bundle(不走 CDN)
import "@fontsource/space-grotesk/400.css";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/700.css";
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/500.css";
import "@fontsource/dm-sans/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/700.css";
// 開場簡報 02 論文圖版風的字型
import "@fontsource/archivo/700.css";
import "@fontsource/archivo/800.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/noto-sans-tc/400.css";
import "@fontsource/noto-sans-tc/700.css";
import "@fontsource/noto-sans-tc/900.css";
import "@fontsource/cormorant/500-italic.css";
// 8-bit 場景的像素字體(英數 + 繁中)
import "@fontsource/press-start-2p/400.css";
import "@chinese-fonts/cubic/dist/Cubic/result.css";
import "./index.css";
import { applyTokens, pickTheme } from "./ui/tokens";

applyTokens(pickTheme());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
