import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface AmountRowProps {
  label: string;
  /** Extra line under the label, e.g. the tier the rate comes from. */
  hint?: string;
  children: ReactNode;
  /** The refund itself: the total of the block (`price-lg`). */
  isTotal?: boolean;
}

/** One line of the refund figures: label on the left, value on the right edge. */
export function AmountRow({ label, hint, children, isTotal = false }: AmountRowProps) {
  return (
    <div className="flex items-baseline justify-between gap-md">
      <dt className="flex min-w-0 flex-col gap-xs">
        <span className={isTotal ? "text-label-lg text-ink" : "text-body-sm text-ink-muted"}>{label}</span>
        {hint && <span className="text-body-sm text-ink-subtle">{hint}</span>}
      </dt>
      <dd className={cn("shrink-0 text-right text-ink", isTotal ? "text-price-lg" : "text-price-md")}>{children}</dd>
    </div>
  );
}
