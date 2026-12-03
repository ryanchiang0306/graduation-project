import { S } from "./strings";

const BG = { alice: "bg-actor-alice", bob: "bg-actor-bob", eve: "bg-actor-eve", system: "bg-fg-faint" } as const;

export function ActorAvatar({ actor, size = "md" }: { actor: keyof typeof BG; size?: "sm" | "md" | "lg" }) {
  const dim = size === "sm" ? "h-6 w-6 text-sm" : size === "lg" ? "h-12 w-12 text-xl" : "h-8 w-8 text-base";
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden className={`inline-flex ${dim} items-center justify-center rounded-full font-bold text-bg-base ${BG[actor]}`}>
        {S.role[actor][0]}
      </span>
      <span className="font-bold">{S.role[actor]}</span>
    </span>
  );
}

export function actorText(actor: string): string {
  return actor === "alice" ? "text-actor-alice" : actor === "bob" ? "text-actor-bob"
    : actor === "eve" ? "text-actor-eve" : "text-fg-muted";
}
