import { cva, type VariantProps } from "class-variance-authority";

/**
 * Height of every admin control: 36px (`control`), raised to 44px (`tap-min`) below 768px and on
 * touch screens (ADMIN_DESIGN.md Layout).
 */
export const ADMIN_CONTROL_HEIGHT_CLASS =
  "h-admin-control max-md:h-admin-tap-min pointer-coarse:h-admin-tap-min";

/** Same rule as a minimum, for rows whose label may wrap (navigation items). */
export const ADMIN_CONTROL_MIN_HEIGHT_CLASS =
  "min-h-admin-control max-md:min-h-admin-tap-min pointer-coarse:min-h-admin-tap-min";

/** Square icon-only control with the same height rules. */
export const ADMIN_ICON_CONTROL_CLASS =
  "size-admin-control max-md:size-admin-tap-min pointer-coarse:size-admin-tap-min";

/**
 * Button styles named after ADMIN_DESIGN.md components: `button-primary`, `button-secondary`,
 * `button-danger`, `button-danger-outline`, `button-ghost`. Shared by `<button>` and links.
 */
export const adminButtonVariants = cva(
  [
    "inline-flex items-center justify-center gap-admin-sm whitespace-nowrap rounded-admin-sm text-admin-label-md",
    "transition-colors duration-100 ease-out disabled:cursor-not-allowed",
    ADMIN_CONTROL_HEIGHT_CLASS,
  ],
  {
    variants: {
      variant: {
        primary:
          "bg-admin-primary px-admin-lg text-admin-on-primary hover:bg-admin-primary-hover active:bg-admin-primary-pressed disabled:bg-admin-border disabled:text-admin-ink-muted",
        secondary:
          "border border-admin-border-strong bg-admin-surface px-admin-lg text-admin-ink hover:bg-admin-row-hover disabled:text-admin-ink-muted",
        // Only as the last confirmation inside a dialog of a blocking action.
        danger:
          "bg-admin-danger px-admin-lg text-admin-on-ink hover:bg-admin-danger-hover disabled:bg-admin-border disabled:text-admin-ink-muted",
        "danger-outline":
          "border border-admin-danger bg-admin-surface px-admin-lg text-admin-danger hover:bg-admin-danger-surface disabled:border-admin-border disabled:text-admin-ink-muted",
        ghost:
          "px-admin-sm text-admin-ink hover:bg-admin-row-hover disabled:text-admin-ink-muted",
      },
    },
    defaultVariants: { variant: "secondary" },
  },
);

export type AdminButtonVariantProps = VariantProps<typeof adminButtonVariants>;
