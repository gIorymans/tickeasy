import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Teach tailwind-merge about the DESIGN.md, ORGANIZATION_DESIGN.md and ADMIN_DESIGN.md typography tokens so `text-label-md`
// is treated as a font size and not as a text color, and about the DESIGN.md and ORGANIZATION_DESIGN.md spacing scale so
// `px-0` passed by a caller overrides the `px-sm` of a variant.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      spacing: [
        "xs",
        "sm",
        "md",
        "lg",
        "xl",
        "2xl",
        "3xl",
        "4xl",
        "gutter-mobile",
        "gutter-desktop",
        "margin-mobile",
        "margin-desktop",
        "tap-min",
        "sticky-bar",
        "header-height",
        "table-row",
      ],
    },
    classGroups: {
      "font-size": [
        {
          text: [
            "headline-display",
            "headline-lg",
            "headline-md",
            "headline-sm",
            "body-lg",
            "body-md",
            "body-sm",
            "label-lg",
            "label-md",
            "label-sm",
            "price-lg",
            "price-md",
            "stub-date",
            "stub-meta",
            "timer",
            "code-md",
            "figure-lg",
            "figure-md",
            "table-cell",
            "admin-title-lg",
            "admin-title-md",
            "admin-title-sm",
            "admin-body-md",
            "admin-body-sm",
            "admin-label-md",
            "admin-label-sm",
            "admin-table-head",
            "admin-table-cell",
            "admin-number-md",
            "admin-number-total",
            "admin-metric-value",
            "admin-code-md",
          ],
        },
      ],
    },
  },
});

/** Joins conditional class names and resolves Tailwind conflicts. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
