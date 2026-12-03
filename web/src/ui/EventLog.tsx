import { useState } from "react";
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

export function EventLog({ events, defaultOpen = false }: { events: LqkdEvent[]; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const shown = events.slice(-80).reverse();
  return (
    <div className="flex min-h-0 flex-col gap-1">
      <button className="self-start rounded-sm bg-bg-raised px-3 py-1 text-sm" onClick={() => setOpen(!open)}>
        {S.panel.log} · {open ? S.log.hide : S.log.show}
      </button>
      {open && (
        <ol className="min-h-0 overflow-auto font-mono text-sm">
          {shown.length === 0 && <li className="text-fg-faint">{S.log.empty}</li>}
          {shown.map((e) => (
            <li key={`${e.run_id}-${e.seq}`} className="flex gap-2">
              <span className="w-12 shrink-0 text-right text-fg-faint">{e.seq}</span>
              <span className={`w-14 shrink-0 ${actorText(e.actor)}`}>{e.actor}</span>
              <span className="shrink-0 text-fg-muted">{e.event}{e.round != null ? ` #${e.round}` : ""}</span>
              <span className="truncate">{summary(e)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
