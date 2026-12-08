import { memo, useState } from "react";
import type { LqkdEvent } from "../lib/types";
import { actorText } from "./ActorAvatar";
import { S } from "./strings";

function summary(e: LqkdEvent): string {
  switch (e.event) {
    case "announce.published": return e.data.summary;
    case "test.result": return `${S.test[e.data.test]} ${e.data.errors}/${e.data.samples}`;
    case "postprocess.step": return `${S.post[e.data.step]}:${e.data.detail}`;
    case "packet.tapped": return e.data.action === "pass" ? S.tap.passed
      : e.data.action === "block" ? S.tap.blocked : `${S.tap.measured}(${e.data.basis})`;
    case "key.final": return `${e.data.matched ? S.result.matched : S.result.mismatched} · ${e.data.length}`;
    case "run.aborted": return S.abort[e.data.reason] ?? e.data.reason;
    default: return "";
  }
}

/** 一筆日誌。事件物件不會被改,同一筆就不用重畫(傳輸中每秒進來幾十筆,只畫新的那筆) */
const Row = memo(function Row({ e }: { e: LqkdEvent }) {
  return (
    <li className="flex items-baseline gap-3 rounded-sm px-1 py-0.5 even:bg-bg-raised/40">
      <span className={`w-12 shrink-0 font-bold ${actorText(e.actor)}`}>{S.role[e.actor]}</span>
      <span className="w-10 shrink-0 font-mono text-fg-faint">{e.round != null ? `#${e.round}` : ""}</span>
      <span className="truncate">{summary(e) || e.event}</span>
    </li>
  );
});

export const EventLog = memo(function EventLog({ events, defaultOpen = false }: { events: LqkdEvent[]; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const shown = events.slice(-80).reverse();
  return (
    <div className="flex min-h-0 flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className="text-sm text-fg-muted">{S.panel.log}</span>
        <button className="ml-auto rounded-full border border-line px-3 py-0.5 text-sm text-fg-muted hover:text-fg-primary"
                onClick={() => setOpen(!open)}>
          {open ? S.log.hide : S.log.show}
        </button>
      </div>
      {open && (
        <ol className="flex min-h-0 flex-col gap-0.5 overflow-auto text-sm">
          {shown.length === 0 && <li className="text-fg-faint">{S.log.empty}</li>}
          {shown.map((e) => <Row key={`${e.run_id}-${e.seq}`} e={e} />)}
        </ol>
      )}
    </div>
  );
});
