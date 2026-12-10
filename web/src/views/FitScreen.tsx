import { type ReactNode, useEffect, useState } from "react";

/**
 * 把畫面以 base(預設 1920×1080)為基準等比縮放到視窗:投影機是 1280×800、1366×768 還是 4K,看起來都跟 1080p 一樣,
 * 不會因為字最小 30px 而把下面的動畫擠出畫面(做法同開場簡報)。
 * 長寬比不同時,短的那一邊對齊基準、長的那一邊多出來的空間給版面自己用(16:10 會變成 1920×1200),不留黑邊。
 * 裡面的 position: fixed 會相對這個縮放框定位(transform 的特性),拉出欄、底部抽屜也跟著縮放。
 */
export function FitScreen({ children, baseW = 1920, baseH = 1080 }: { children: ReactNode; baseW?: number; baseH?: number }) {
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  const s = Math.min(size.w / baseW, size.h / baseH);
  return (
    // overflow: clip 而不是 hidden:hidden 仍是捲動容器,點拉出欄時瀏覽器會為了顯示焦點把整個畫面捲走
    <div className="fixed inset-0" style={{ overflow: "clip" }}>
      <div style={{ width: size.w / s, height: size.h / s, transform: `scale(${s})`, transformOrigin: "0 0", overflow: "clip" }}>
        {children}
      </div>
    </div>
  );
}
