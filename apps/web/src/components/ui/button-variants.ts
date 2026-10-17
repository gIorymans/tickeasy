import { cva, type VariantProps } from "class-variance-authority";

/**
 * Button styles named after DESIGN.md components (`button-primary`, `button-secondary`,
 * `button-tertiary`). Shared by `<button>` and link elements styled as buttons.
 */
export const buttonVariants = cva(
  "inline-flex min-w-tap-min items-center justify-center gap-sm whitespace-nowrap transition-colors duration-120 ease-out disabled:cursor-not-allowed",
  {
    variants: {
      variant: {
        primary:
          "h-3xl rounded-sm bg-primary px-[20px] text-label-lg text-on-primary hover:bg-primary-hover active:bg-primary-pressed disabled:bg-border disabled:text-ink-muted",
        secondary:
          "h-3xl rounded-sm border-[1.5px] border-ink bg-surface px-[20px] text-label-lg text-ink hover:border-border-strong disabled:border-border disabled:text-ink-muted",
        tertiary:
          "h-tap-min px-sm text-label-md text-ink underline underline-offset-4 disabled:text-ink-muted",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);

export type ButtonVariantProps = VariantProps<typeof buttonVariants>;
