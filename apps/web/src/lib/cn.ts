import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Teach tailwind-merge about the DESIGN.md and ORGANIZATION_DESIGN.md typography tokens so `text-label-md`
// is treated as a font size and not as a text color.
const twMerge = extendTailwindMerge({
  extend: {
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
