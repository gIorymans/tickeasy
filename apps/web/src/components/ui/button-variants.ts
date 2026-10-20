import { cva, type VariantProps } from "class-variance-authority";

/**
 * Button styles named after DESIGN.md components (`button-primary`, `button-secondary`,
 * `button-tertiary`, `button-momo`) and ORGANIZATION_DESIGN.md `button-danger`. Shared by `<button>` and
 * link elements styled as buttons.
 * Sizes: `regular` is the 48px buyer button; `compact` is the 44px button of the denser
 * organization workspace (ORGANIZATION_DESIGN.md Components, buttons).
 */
export const buttonVariants = cva(
  "inline-flex min-w-tap-min items-center justify-center gap-sm whitespace-nowrap transition-colors duration-120 ease-out disabled:cursor-not-allowed",
  {
    variants: {
      variant: {
        primary:
          "rounded-sm bg-primary px-[20px] text-label-lg text-on-primary hover:bg-primary-hover active:bg-primary-pressed disabled:bg-border disabled:text-ink-muted",
        secondary:
          "rounded-sm border-[1.5px] border-ink bg-surface px-[20px] text-label-lg text-ink hover:border-border-strong disabled:border-border disabled:text-ink-muted",
        tertiary:
          "h-tap-min px-sm text-label-md text-ink underline underline-offset-4 disabled:text-ink-muted",
        // Only for paying with MoMo on booking step 3, in MoMo's brand colour (DESIGN.md Colors).
        momo: "rounded-sm bg-momo px-[20px] text-label-lg text-on-momo disabled:bg-border disabled:text-ink-muted",
        // Only inside a destructive confirmation dialog.
        danger:
          "rounded-sm bg-danger px-[20px] text-label-lg text-on-ink hover:bg-danger-hover disabled:bg-border disabled:text-ink-muted",
      },
      size: {
        regular: "",
        compact: "",
      },
    },
    compoundVariants: [
      { variant: ["primary", "secondary", "danger", "momo"], size: "regular", className: "h-3xl" },
      { variant: ["primary", "secondary", "danger", "momo"], size: "compact", className: "h-tap-min" },
    ],
    defaultVariants: { variant: "primary", size: "regular" },
  },
);

export type ButtonVariantProps = VariantProps<typeof buttonVariants>;
