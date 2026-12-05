"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useTranslations } from "next-intl";
import type { BookingClassOption, SelectionIssue } from "@/lib/booking/ticket-selection";
import type { SessionBooking } from "@/types/booking";
import type { HoldFailure } from "./use-hold-reservation";
import { useEventFormatters } from "./use-event-formatters";

/** Joins seat labels for messages, e.g. "F5, F9". */
function joinLabels(labels: readonly string[]): string {
  return labels.join(", ");
}

/**
 * Sentences of booking step 1 built from the selection rules: limit explanations, the reason the
 * hold button is disabled and what a refused hold means. One place, so the stepper, the seat map,
 * the summary and the phone bar say the same thing.
 */
export function useBookingMessages(booking: SessionBooking) {
  const apiMessage = useApiErrorMessage();
  const t = useTranslations("Booking");
  const { describeDate, formatTime } = useEventFormatters();
  const { maxTicketsPerAccount: max } = booking.event;
  const purchased = booking.purchasedTicketCount;

  /** Why "+" (or another seat) is locked for a class; null while more can be added. */
  const limitText = (option: BookingClassOption): string | null => {
    switch (option.limit) {
      case null:
        return null;
      case "REMAINING":
        return t("classes.limit.REMAINING", { count: option.remaining });
      case "MAX_PER_ORDER":
        return null;
      case "ACCOUNT":
        return purchased > 0
          ? t("classes.limit.ACCOUNT_PURCHASED", { max, purchased })
          : t("classes.limit.ACCOUNT", { count: max });
    }
  };

  /** Status tag text of a class that cannot be bought, with the opening time when known. */
  const saleStateText = (option: BookingClassOption): string | null => {
    if (option.saleState === "ON_SALE") return null;
    if (option.saleState === "NOT_OPEN") {
      const opensAt = option.offer.ticketClass.saleStartAt;
      return t("classes.opensAt", { time: formatTime(opensAt), date: describeDate(opensAt).dayMonth });
    }
    return t(`classes.state.${option.saleState}`);
  };

  const orphanText = (labels: readonly string[]) => t("seats.orphan", { labels: joinLabels(labels) });

  const takenText = (labels: readonly string[]) => t("seats.taken", { labels: joinLabels(labels) });

  /** Reason shown next to the disabled "Giữ chỗ và tiếp tục". */
  const issueText = (issue: SelectionIssue): string => {
    switch (issue.kind) {
      case "EMPTY":
        return t("hold.issue.EMPTY");
      case "CLASS_CLOSED":
        return t("hold.issue.CLASS_CLOSED", { className: issue.className });
      case "OVER_REMAINING":
        return t("hold.issue.OVER_REMAINING", { className: issue.className, remaining: issue.remaining });
      case "OVER_ACCOUNT":
        return t("hold.issue.OVER_ACCOUNT", { allowed: issue.allowed, excess: issue.excess });
      case "ORPHAN":
        return orphanText(issue.labels);
    }
  };

  /** What a refused hold means and how to go on; null when another part of the page explains it. */
  const failureText = (failure: HoldFailure): string | null => {
    switch (failure.kind) {
      case "seatTaken":
        return takenText(failure.labels);
      case "soldOut":
        return t("hold.failure.soldOut", { className: failure.className, remaining: failure.remaining });
      case "accountLimit":
        return t("hold.failure.accountLimit", { max: failure.max, purchased: failure.purchased });
      case "orphanSeat":
        return t("hold.failure.orphanSeat");
      case "network":
        return t("hold.failure.network");
      case "unknown":
        return apiMessage(failure.error) ?? t("hold.failure.unknown");
      // The paused notice and the earlier-hold dialog replace the message.
      case "salePaused":
      case "activeReservation":
        return null;
    }
  };

  return { limitText, saleStateText, orphanText, takenText, issueText, failureText };
}
