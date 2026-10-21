"use client";

import { useTranslations } from "next-intl";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { groupRefundSummary } from "@/lib/tickets/ticket-groups";
import type { TicketGroup } from "@/types/ticket";

/**
 * `notice-change`: the organizer moved the session time or venue (event-management-business 1.1).
 * Shown above the ticket so the buyer sees the new time before the old one printed in memory.
 */
function ChangeNotice({ group }: { group: TicketGroup }) {
  const t = useTranslations("MyTickets.notice");
  const { formatDateTime } = useEventFormatters();
  const change = group.change;
  if (!change) return null;

  return (
    <div className="flex flex-col gap-xs bg-info-surface p-lg text-body-sm text-ink">
      {change.previousStartsAt && (
        <p>
          {t("timeChanged", {
            previous: formatDateTime(change.previousStartsAt),
            current: formatDateTime(group.session.startsAt),
          })}
        </p>
      )}
      {change.previousVenueName && (
        <p className="break-words">
          {t("venueChanged", { previous: change.previousVenueName, current: group.event.venueName })}
        </p>
      )}
    </div>
  );
}

/**
 * `notice-cancelled`: the organizer cancelled the session or the event, so every ticket is refunded
 * 100% (pricing-fee-business 6), with how far the refund has got.
 */
function CancelledNotice({ group }: { group: TicketGroup }) {
  const t = useTranslations("MyTickets.notice");
  const { formatPrice } = useEventFormatters();
  const refund = groupRefundSummary(group);

  let refundLine: string;
  if (!refund) {
    refundLine = t("refundNotStarted");
  } else {
    const values = { amount: formatPrice(refund.amount), count: refund.ticketCount };
    refundLine =
      refund.status === "SUCCESS"
        ? t("refundSuccess", values)
        : refund.status === "FAILED"
          ? t("refundFailed", values)
          : t("refundPending", values);
  }

  return (
    <div className="flex flex-col gap-xs bg-danger-surface p-lg text-body-sm text-ink">
      <p className="text-label-md">{t(group.isEventCancelled ? "eventCancelled" : "sessionCancelled")}</p>
      <p>
        {t("cancelledBody")} {refundLine}
      </p>
    </div>
  );
}

/** Notices printed above a ticket: a cancellation first, then a time or venue change. */
export function TicketNotices({ group }: { group: TicketGroup }) {
  if (!group.isCancelled && !group.change) return null;
  return (
    <div className="flex flex-col gap-xs">
      {group.isCancelled && <CancelledNotice group={group} />}
      {!group.isCancelled && group.change && <ChangeNotice group={group} />}
    </div>
  );
}
