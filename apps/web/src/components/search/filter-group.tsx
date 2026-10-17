import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * `scroll`: one horizontally scrolling row, used on phones (DESIGN.md chips never wrap there).
 * `wrap`: chips wrap inside the narrow desktop filter column.
 */
export type ChipLayout = "scroll" | "wrap";

interface FilterGroupProps {
  legend: string;
  chipLayout: ChipLayout;
  /** Chips of the group. */
  children: ReactNode;
  /** Content below the chips, e.g. custom date fields or an error. */
  footer?: ReactNode;
}

/** Labelled group of filter chips; a `fieldset` so the legend names every chip in it. */
export function FilterGroup({ legend, chipLayout, children, footer }: FilterGroupProps) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-xs text-label-md text-ink-muted">{legend}</legend>
      <div
        className={cn(
          "flex gap-x-sm",
          chipLayout === "scroll"
            ? "-mx-lg overflow-x-auto px-lg scrollbar-none"
            : "flex-wrap",
        )}
      >
        {children}
      </div>
      {footer}
    </fieldset>
  );
}
