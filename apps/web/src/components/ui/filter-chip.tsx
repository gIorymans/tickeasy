import { Check } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export interface FilterChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> {
  isSelected: boolean;
}

/**
 * Toggle chip (DESIGN.md `chip-filter` / `chip-filter-selected`): the selected state is shown
 * by the ink background and a check mark, and exposed to assistive tech with `aria-pressed`.
 * The 36px chip sits in a 44px hit area (`tap-min`).
 */
export function FilterChip({ isSelected, className, children, ...props }: FilterChipProps) {
  return (
    <button
      type="button"
      aria-pressed={isSelected}
      className={cn("group inline-flex min-h-tap-min shrink-0 items-center", className)}
      {...props}
    >
      <span
        className={cn(
          "inline-flex h-[36px] items-center gap-xs rounded-sm border px-md text-label-md whitespace-nowrap transition-colors duration-120 ease-out",
          isSelected
            ? "border-ink bg-ink text-on-ink"
            : "border-border-strong bg-surface text-ink group-hover:border-ink",
        )}
      >
        {isSelected && <Check aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />}
        {children}
      </span>
    </button>
  );
}
