import { useId, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { ButtonVariantProps } from "@/components/ui/button-variants";
import { cn } from "@/lib/cn";

interface DisabledReasonButtonProps {
  label: string;
  /** Why the action is blocked by the current data, e.g. "Không sửa được sơ đồ: suất diễn đã mở bán". */
  reason: string;
  variant?: ButtonVariantProps["variant"];
  className?: string;
  /** Other actions shown on the same row as the button, above the reason. */
  children?: ReactNode;
}

/**
 * Action the role is allowed to take but the data state blocks: the button stays visible,
 * disabled, with the reason written next to it (ORGANIZATION_DESIGN.md Overview, permissions).
 */
export function DisabledReasonButton({
  label,
  reason,
  variant = "primary",
  className,
  children,
}: DisabledReasonButtonProps) {
  const reasonId = useId();
  return (
    <div className={cn("flex flex-col items-start gap-xs", className)}>
      <div className="flex flex-wrap items-center gap-md">
        <Button variant={variant} size="compact" disabled aria-describedby={reasonId}>
          {label}
        </Button>
        {children}
      </div>
      <p id={reasonId} className="text-body-sm text-ink-subtle">
        {reason}
      </p>
    </div>
  );
}
