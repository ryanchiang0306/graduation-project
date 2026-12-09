import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// 字體檔打包進 bundle(不走 CDN)
import "@fontsource/space-grotesk/400.css";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/700.css";
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/500.css";
import "@fontsource/dm-sans/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/700.css";
// 02 論文圖版風的字型
import "@fontsource/archivo/700.css";
import "@fontsource/archivo/800.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/noto-sans-tc/400.css";
import "@fontsource/noto-sans-tc/700.css";
import "@fontsource/noto-sans-tc/900.css";
import "@fontsource/cormorant/500-italic.css";
import "../index.css";
import "./deck.css";
import { applyTokens, pickTheme } from "../ui/tokens";
import { IntroDeck } from "./IntroDeck";

// 開場簡報的獨立入口:不連任何伺服器,純靜態頁面(可放 GitHub Pages,或直接雙擊 deck/index.html)
applyTokens(pickTheme());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <div className="h-screen w-screen"><IntroDeck /></div>
  </StrictMode>,
);
