"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Container } from "@/components/layout/container";
import { HEADER_SLOT_ID } from "@/components/layout/layout-constants";
import { HOLD_URGENT_MS } from "@/config/api";
import { useHoldAnnouncement } from "@/hooks/use-hold-announcement";
import { useSecondsLeft } from "@/hooks/use-deadline";
import { formatCountdown, toDurationAttribute } from "@/lib/booking/countdown";
import { cn } from "@/lib/cn";

function subscribeNever(): () => void {
  return () => undefined;
}

/** The header slot exists once the page is in the browser; null while rendering on the server. */
function useHeaderSlot(): HTMLElement | null {
  return useSyncExternalStore(
    subscribeNever,
    () => document.getElementById(HEADER_SLOT_ID),
    () => null,
  );
}

interface HoldTimerBarProps {
  /** Hold deadline on the browser clock (gateway `expires_at` corrected by the clock offset). */
  deadline: number;
  onCancel: () => void;
}

/**
 * `hold-timer`: ink bar stuck right under the header from the hold until the hand-off to MoMo,
 * with "Đang giữ chỗ cho bạn" and `mm:ss`; red (`hold-timer-urgent`) below 60 seconds. The digits
 * change instantly, without flip or pulse (DESIGN.md Motion). Rendered into the header slot.
 */
export function HoldTimerBar({ deadline, onCancel }: HoldTimerBarProps) {
  const t = useTranslations("Booking.timer");
  const secondsLeft = useSecondsLeft(deadline) ?? 0;
  const announcement = useHoldAnnouncement(secondsLeft);
  const slot = useHeaderSlot();
  const isUrgent = secondsLeft * 1_000 < HOLD_URGENT_MS;

  const bar = (
    <div className={cn("text-on-ink transition-colors duration-120 ease-out", isUrgent ? "bg-danger" : "bg-ink")}>
      <Container className="flex h-[56px] items-center gap-md">
        <p className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-md">
          <span className="text-label-md">{t("label")}</span>
          <span className="sr-only">{t("remaining")}</span>
          <time role="timer" dateTime={toDurationAttribute(secondsLeft)} className="text-timer">
            {formatCountdown(secondsLeft)}
          </time>
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex h-tap-min shrink-0 items-center px-sm text-label-md text-on-ink underline underline-offset-4"
        >
          {t("cancel")}
        </button>
      </Container>
      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </p>
    </div>
  );

  return slot ? createPortal(bar, slot) : null;
}
