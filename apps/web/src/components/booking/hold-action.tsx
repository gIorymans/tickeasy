"use client";

import { useTranslations } from "next-intl";
import { InlineError } from "@/components/feedback/inline-error";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export interface HoldActionState {
  hold: () => void;
  isHolding: boolean;
  /** Why the hold cannot be sent yet ("Chọn ít nhất 1 vé"), or null when it can. */
  blockedReason: string | null;
  /** What the gateway answered to the last attempt, or null. */
  failureMessage: string | null;
}

/** "Giữ chỗ và tiếp tục" with its disabled reason always shown next to it (DESIGN.md buttons). */
export function HoldButton({
  action,
  describedBy,
  className,
}: {
  action: HoldActionState;
  describedBy: string;
  className?: string;
}) {
  const t = useTranslations("Booking.hold");
  return (
    <Button
      disabled={action.isHolding || action.blockedReason !== null}
      aria-describedby={describedBy}
      onClick={action.hold}
      className={className}
    >
      {action.isHolding ? t("submitting") : t("submit")}
    </Button>
  );
}

/** Refused hold: what happened and how to continue; announced when it appears. */
export function HoldFailure({ message, className }: { message: string | null; className?: string }) {
  if (!message) return null;
  return (
    <div className={className}>
      <InlineError message={message} />
    </div>
  );
}

/** Desktop footer of the order summary: the failure, the hold button and its reason. */
export function HoldActionPanel({ action }: { action: HoldActionState }) {
  const reasonId = "hold-reason-desktop";
  return (
    <div className="flex flex-col gap-md">
      <HoldFailure message={action.failureMessage} />
      <HoldButton action={action} describedBy={reasonId} className="w-full" />
      <p id={reasonId} aria-live="polite" className={cn("text-body-sm text-ink-muted", !action.blockedReason && "sr-only")}>
        {action.blockedReason ?? ""}
      </p>
    </div>
  );
}
