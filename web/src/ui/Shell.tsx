import type { ReactNode } from "react";
import { S } from "./strings";

/**
 * 固定版面(UI 規則 §2):標題列 / 三欄 1:1:1 / 時間軸 / 日誌 + 錯誤率。
 * 協定只能決定面板裡放什麼,不能改位置或數量。
 */
export function Shell({ header, alice, channel, bob, timeline, log, rates }: {
  header: ReactNode; alice: ReactNode; channel: ReactNode; bob: ReactNode;
  timeline: ReactNode; log: ReactNode; rates: ReactNode;
}) {
  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <header className="glass flex flex-wrap items-center gap-x-5 gap-y-1 rounded-lg px-5 py-3 shadow-panel">{header}</header>
      <main className="grid min-h-0 flex-1 grid-cols-3 gap-3">
        {alice}{channel}{bob}
      </main>
      <section className="glass rounded-lg px-5 py-3 shadow-panel" aria-label={S.panel.timeline}>
        <div className="mb-1.5 text-sm text-fg-muted">{S.panel.timeline}</div>
        <div className="max-h-[16vh] overflow-auto p-2">{timeline}</div>
      </section>
      <footer className="grid max-h-[24vh] min-h-0 grid-cols-2 gap-3">
        <div className="glass min-h-0 overflow-hidden rounded-lg px-5 py-3 shadow-panel">{log}</div>
        <div className="glass flex flex-col gap-3 overflow-auto rounded-lg px-5 py-3 shadow-panel">
          <div className="text-sm text-fg-muted">{S.panel.rates}</div>
          {rates}
        </div>
      </footer>
    </div>
  );
}
