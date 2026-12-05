"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

interface StepperProps {
  /** Step names in order, e.g. "Thông tin pháp lý". */
  labels: readonly string[];
  currentIndex: number;
  /** Steps already completed; they get a check and can be reopened. */
  isDone: (index: number) => boolean;
  /** Opens a completed step or the current one; later steps open through "Tiếp tục" only. */
  onSelect: (index: number) => void;
  /** `primary` paints the current and completed steps ticket yellow (event creation). */
  tone?: "ink" | "primary";
  className?: string;
}

/**
 * Numbered step row of a multi-step form (`stepper-step`), used only where steps depend on each
 * other: organizer registration and event creation. The current step is ink, done steps have a
 * check, later steps are muted. Phones show "Bước 3/5 · Tên bước" with a thin progress bar.
 */
export function Stepper({ labels, currentIndex, isDone, onSelect, tone = "ink", className }: StepperProps) {
  const yellow = tone === "primary";
  const t = useTranslations("Stepper");
  const total = labels.length;

  return (
    <nav aria-label={t("label")} className={className}>
      <div className="flex flex-col gap-sm md:hidden">
        <p className="text-label-md text-ink" aria-current="step">
          {t("compact", { current: currentIndex + 1, total, name: labels[currentIndex] })}
        </p>
        <div aria-hidden className="h-xs w-full rounded-full bg-border">
          <div
            className={cn("h-full rounded-full transition-[width] duration-120 ease-out", yellow ? "bg-primary" : "bg-ink")}
            style={{ width: `${((currentIndex + 1) / total) * 100}%` }}
          />
        </div>
      </div>

      <ol className="hidden flex-wrap gap-xs bg-surface md:flex">
        {labels.map((label, index) => {
          const isCurrent = index === currentIndex;
          const done = !isCurrent && isDone(index);
          const isReachable = isCurrent || done;
          const content = (
            <>
              <span
                aria-hidden
                className={cn(
                  "inline-flex size-xl shrink-0 items-center justify-center rounded-full text-label-sm",
                  isCurrent ? "bg-on-ink text-ink" : done ? (yellow ? "bg-primary text-on-primary" : "bg-ink text-on-ink") : "border border-border-strong",
                )}
              >
                {done ? <Check size={14} strokeWidth={2.25} /> : index + 1}
              </span>
              <span className="whitespace-nowrap">{label}</span>
              {done && <span className="sr-only">{t("done")}</span>}
            </>
          );
          const stepClass = cn(
            "inline-flex h-tap-min items-center gap-sm rounded-sm px-sm text-label-md transition-colors duration-120 ease-out",
            isCurrent ? (yellow ? "bg-primary text-on-primary" : "bg-ink text-on-ink") : done ? "bg-surface text-ink" : "bg-surface text-ink-muted",
          );
          return (
            <li key={label} className="flex">
              {isReachable && !isCurrent ? (
                <button type="button" onClick={() => onSelect(index)} className={cn(stepClass, "hover:bg-neutral")}>
                  {content}
                </button>
              ) : (
                <span className={stepClass} aria-current={isCurrent ? "step" : undefined}>
                  {content}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
