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
        // Only for paying with ZaloPay on booking step 3: its logo blue with a green slash on the right.
        // The label is padded away from the slash, so white text stays on the blue.
        zalopay:
          "relative overflow-hidden rounded-sm bg-zalopay-blue pl-[16px] pr-[22%] text-label-lg text-on-zalopay before:pointer-events-none before:absolute before:inset-y-0 before:right-0 before:w-[20%] before:bg-zalopay-green before:[clip-path:polygon(40%_0,100%_0,100%_100%,0_100%)] hover:brightness-110 active:brightness-95 disabled:bg-border disabled:text-ink-muted disabled:before:hidden",
        // Entry point to a destructive action (e.g. leaving an organization): red outline that fills on hover.
        "danger-outline":
          "rounded-sm border-[1.5px] border-danger bg-surface px-[20px] text-label-lg text-danger hover:bg-danger hover:text-on-ink disabled:border-border disabled:text-ink-muted disabled:hover:bg-surface",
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
      { variant: ["primary", "secondary", "danger", "danger-outline", "momo", "zalopay"], size: "regular", className: "h-3xl" },
      { variant: ["primary", "secondary", "danger", "danger-outline", "momo", "zalopay"], size: "compact", className: "h-tap-min" },
    ],
    defaultVariants: { variant: "primary", size: "regular" },
  },
);

export type ButtonVariantProps = VariantProps<typeof buttonVariants>;
