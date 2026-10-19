import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface WaitingRoomMessageProps {
  title: string;
  body: string;
  /** `h1` when no event header is shown above (the place or the session is unknown). */
  headingLevel: 1 | 2;
  /** `warning` for paused sales (DESIGN.md semantic colours); other outcomes are neutral facts. */
  tone?: "neutral" | "warning";
  actions: ReactNode;
}

/**
 * Outcome that replaces the position: admitted, sold out, paused, lost place, another tab,
 * failure. One sentence of what happened and the next action (DESIGN.md empty and error states).
 */
export function WaitingRoomMessage({ title, body, headingLevel, tone = "neutral", actions }: WaitingRoomMessageProps) {
  const Heading = headingLevel === 1 ? "h1" : "h2";

  return (
    <section
      className={cn("flex flex-col gap-md p-xl text-ink", tone === "warning" ? "bg-warning-surface" : "bg-surface")}
    >
      <Heading className={headingLevel === 1 ? "text-headline-md" : "text-headline-sm"}>{title}</Heading>
      <p className="text-body-md">{body}</p>
      <div className="flex flex-col gap-sm pt-xs sm:flex-row sm:flex-wrap sm:items-center sm:gap-md">
        {actions}
      </div>
    </section>
  );
}
