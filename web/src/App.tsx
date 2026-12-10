import { useEffect, useState } from "react";
import { BriefingOverlay } from "./views/common";
import { Eve } from "./views/Eve";
import { FitScreen } from "./views/FitScreen";
import { Monitor } from "./views/Monitor";
import { Party } from "./views/Party";
import { Stage } from "./views/Stage";

type Route = "loading" | "eve" | "stage" | "monitor" | "alice" | "bob";

/**
 * 同一份 bundle 由三個伺服器提供:
 * - Channel(PC1:8080):/ 與 /monitor → 監控畫面(Demo 投影,Alice | 通道 | Bob)、/eve → 手機 Eve、/stage → 舊版 Stage
 * - Alice(PC1:8001)、Bob(PC2:8002):/ → 該角色畫面(由 /api/status 判斷)
 */
export function App() {
  const [route, setRoute] = useState<Route>("loading");
  useEffect(() => {
    const path = window.location.pathname.replace(/\/+$/, "");
    if (path === "/eve") { setRoute("eve"); return; }
    if (path === "/stage") { setRoute("stage"); return; }
    if (path === "/monitor") { setRoute("monitor"); return; }
    if (path === "/alice" || path === "/bob") { setRoute(path.slice(1) as Route); return; }
    fetch("/api/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => setRoute(s?.role === "alice" || s?.role === "bob" ? s.role : "monitor"))
      .catch(() => setRoute("monitor"));
  }, []);

  // 按 F 進入 / 離開全螢幕(Esc 也能離開);監控、Alice、Bob、Stage 都一樣。在輸入框裡打字時不攔
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "f" && e.key !== "F") return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      e.preventDefault();
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen?.().catch(() => { /* 瀏覽器不給就算了 */ });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // 按 D:所有畫面一起蓋上「說明進行中...」(狀態在 Channel;Alice / Bob 讀自己程式的 /api/status)
  const veil = <BriefingOverlay keys url={route === "alice" || route === "bob" ? "/api/status" : "/api/info"} />;

  if (route === "eve") return <Eve />;
  if (route === "stage") return <><Stage />{veil}</>;
  // 監控畫面給投影機:以 1920×1080 為基準等比縮放,解析度不同看起來都一樣
  if (route === "monitor") return <><FitScreen><Monitor /></FitScreen>{veil}</>;
  if (route === "alice" || route === "bob") return <><Party role={route} />{veil}</>;
  return null;
}
