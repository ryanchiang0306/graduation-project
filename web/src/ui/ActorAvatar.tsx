import { S } from "./strings";

const BG = { alice: "bg-actor-alice", bob: "bg-actor-bob", eve: "bg-actor-eve", system: "bg-fg-faint" } as const;

/** onClick 有給時整顆變成按鈕(Party 左上角:點了播待機展示) */
export function ActorAvatar({ actor, size = "md", onClick, label }: {
  actor: keyof typeof BG; size?: "sm" | "md" | "lg"; onClick?: () => void; label?: string;
}) {
  const dim = size === "sm" ? "h-6 w-6 text-sm" : size === "lg" ? "h-12 w-12 text-xl" : "h-8 w-8 text-base";
  const circle = (
    <span aria-hidden className={`inline-flex ${dim} items-center justify-center rounded-full font-bold text-bg-base ${BG[actor]} ${
      onClick ? "transition-transform duration-200 group-hover:scale-110 group-hover:shadow-glow" : ""}`}>
      {S.role[actor][0]}
    </span>
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-label={label} title={label}
              className="group inline-flex items-center gap-2 rounded-full pr-3 hover:bg-fg-primary/5">
        {circle}<span className="font-bold">{S.role[actor]}</span>
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-2">
      {circle}<span className="font-bold">{S.role[actor]}</span>
    </span>
  );
}

export function actorText(actor: string): string {
  return actor === "alice" ? "text-actor-alice" : actor === "bob" ? "text-actor-bob"
    : actor === "eve" ? "text-actor-eve" : "text-fg-muted";
}
