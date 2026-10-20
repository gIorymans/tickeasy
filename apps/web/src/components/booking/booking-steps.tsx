import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

const STEPS = ["tickets", "details", "payment"] as const;

export type BookingStep = (typeof STEPS)[number];

/**
 * The three numbered booking steps (DESIGN.md Layout: the only numbered sequence of the buyer app).
 * The current step is ink, done steps carry a check, later steps are muted. Steps are not links:
 * the flow moves forward through its buttons only.
 */
export function BookingSteps({ current }: { current: BookingStep }) {
  const t = useTranslations("Booking.steps");
  const currentIndex = STEPS.indexOf(current);

  return (
    <nav aria-label={t("label")} className="w-full md:max-w-reading-max">
      <ol className="flex items-center gap-xs">
        {STEPS.map((step, index) => {
          const isCurrent = index === currentIndex;
          const isDone = index < currentIndex;
          const isLast = index === STEPS.length - 1;
          return (
            <li
              key={step}
              aria-current={isCurrent ? "step" : undefined}
              className={cn("flex items-center gap-sm", !isLast && "flex-1")}
            >
              <span
                className={cn(
                  "inline-flex size-xl shrink-0 items-center justify-center rounded-sm text-label-sm",
                  isCurrent || isDone ? "bg-ink text-on-ink" : "border border-border-strong text-ink-subtle",
                )}
              >
                {isDone ? <Check aria-hidden size={14} strokeWidth={2.25} /> : index + 1}
              </span>
              <span className={cn("text-label-md whitespace-nowrap", isCurrent || isDone ? "text-ink" : "text-ink-subtle")}>
                {t(step)}
                {isDone && <span className="sr-only"> ({t("done")})</span>}
              </span>
              {!isLast && <span aria-hidden className="h-px min-w-sm flex-1 bg-border" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
