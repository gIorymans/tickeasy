import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface OutcomeMessageProps {
  title: string;
  body: string;
  /** `h1` when no event header is shown above (the event or the session is unknown). */
  headingLevel: 1 | 2;
  /**
   * `warning` for paused sales, `success` for a confirmed payment (DESIGN.md semantic colours);
   * other outcomes are neutral facts.
   */
  tone?: "neutral" | "warning" | "success";
  /** Facts that belong to the outcome, between the sentence and the actions (e.g. the order code). */
  children?: ReactNode;
  /** Next action; omitted only while the page is waiting for an answer it shows by itself. */
  actions?: ReactNode;
  /** Optional extras after the next action (e.g. "Thêm vào lịch"), so the main action comes first. */
  footer?: ReactNode;
}

const TONE_CLASS = {
  neutral: "bg-surface",
  warning: "bg-warning-surface",
  success: "bg-success-surface",
} as const;

/**
 * Outcome block of a flow screen (waiting room, booking, payment result): what happened in one
 * sentence and the next action (DESIGN.md empty and error states).
 */
export function OutcomeMessage({
  title,
  body,
  headingLevel,
  tone = "neutral",
  children,
  actions,
  footer,
}: OutcomeMessageProps) {
  const Heading = headingLevel === 1 ? "h1" : "h2";

  return (
    <section className={cn("flex flex-col gap-md p-xl text-ink", TONE_CLASS[tone])}>
      <Heading className={headingLevel === 1 ? "text-headline-md" : "text-headline-sm"}>{title}</Heading>
      <p className="text-body-md">{body}</p>
      {children}
      {actions && (
        <div className="flex flex-col gap-sm pt-xs sm:flex-row sm:flex-wrap sm:items-center sm:gap-md">
          {actions}
        </div>
      )}
      {footer}
    </section>
  );
}
