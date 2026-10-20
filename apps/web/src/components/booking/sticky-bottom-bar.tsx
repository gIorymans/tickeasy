"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Phones and tablets: 72px bar fixed above the tab bar (DESIGN.md Layout, booking), holding the
 * collapsed order summary and the step's main button. `data-sticky-bar` lets the layout reserve
 * the bar's height.
 */
export function StickyBottomBar({ children }: { children: ReactNode }) {
  return (
    <div
      data-sticky-bar
      className="fixed inset-x-0 bottom-[calc(var(--spacing-4xl)+env(safe-area-inset-bottom))] z-20 bg-surface shadow-sticky-bar md:bottom-0 md:pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className="mx-auto flex h-sticky-bar max-w-content-max items-center gap-md px-margin-mobile md:px-margin-desktop">
        {children}
      </div>
    </div>
  );
}

interface BarSummaryButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "type"> {
  /** Amount already formatted, e.g. "1.200.000 ₫". */
  amount: string;
  /** Second line: ticket count or why the main button is disabled. */
  caption: string;
  captionId: string;
  /** Read before the amount, e.g. "Xem tóm tắt đơn hàng". */
  srLabel: string;
  /** Up for a sheet that slides up; down for a summary further down the page. */
  direction: "up" | "down";
}

/** Left part of the bar: amount and caption; tapping it shows the full order summary. */
export function BarSummaryButton({
  amount,
  caption,
  captionId,
  srLabel,
  direction,
  className,
  ...buttonProps
}: BarSummaryButtonProps) {
  const Icon = direction === "up" ? ChevronUp : ChevronDown;
  return (
    <button
      type="button"
      className={cn("-ml-sm flex h-full min-w-0 flex-1 items-center gap-xs rounded-sm px-sm text-left", className)}
      {...buttonProps}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="sr-only">{srLabel}. </span>
        <span className="truncate text-price-md text-ink">{amount}</span>
        <span id={captionId} aria-live="polite" className="line-clamp-2 text-label-sm text-ink-muted">
          {caption}
        </span>
      </span>
      <Icon aria-hidden size={20} strokeWidth={1.75} className="shrink-0 text-ink" />
    </button>
  );
}
