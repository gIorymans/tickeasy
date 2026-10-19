import { cva } from "class-variance-authority";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { StatusTone } from "@/lib/organization/status-tone";

/** `status-tag-*` of ORGANIZATION_DESIGN.md: a text label on the tone's light surface. */
const statusTagVariants = cva(
  "inline-flex max-w-full items-center rounded-sm px-[6px] py-xs text-label-sm whitespace-nowrap",
  {
    variants: {
      tone: {
        positive: "bg-success-surface text-success",
        waiting: "bg-info-surface text-info",
        attention: "bg-warning-surface text-warning",
        negative: "bg-danger-surface text-danger",
        neutral: "bg-neutral text-ink-muted",
      } satisfies Record<StatusTone, string>,
    },
  },
);

interface StatusTagProps {
  tone: StatusTone;
  /** Business term of the status, never a dot or colour alone. */
  children: ReactNode;
  className?: string;
}

export function StatusTag({ tone, children, className }: StatusTagProps) {
  return <span className={cn(statusTagVariants({ tone }), className)}>{children}</span>;
}
