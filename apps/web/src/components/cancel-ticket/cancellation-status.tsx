"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { TicketStatusTag } from "@/components/tickets/ticket-status-tag";
import { ButtonLink } from "@/components/ui/button-link";
import { ROUTES, ticketDetailPath } from "@/config/routes";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { useTicketFormatters } from "@/hooks/use-ticket-formatters";
import { Link } from "@/i18n/navigation";
import type { OrderCancellation } from "@/types/ticket";
import { AmountRow } from "./amount-row";
import { RefundStateTag } from "./refund-state-tag";

interface CancellationStatusProps {
  ticketId: string;
  cancellation: OrderCancellation;
  /** Move focus here: the request was just sent and the dialog that held focus is gone. */
  takeFocus: boolean;
}

/**
 * The cancellation of the order and its refund to MoMo ("Đang hoàn", "Đã hoàn", "Thất bại"). The
 * order and the refund are two axes (buyer-order-cancellation-flow 1.5): the tickets read "Đã hủy"
 * once the order is cancelled, and "Mất hiệu lực" while the refund still locks them.
 */
export function CancellationStatus({ ticketId, cancellation, takeFocus }: CancellationStatusProps) {
  const t = useTranslations("CancelTicket");
  const { formatPrice, formatRateBp } = useEventFormatters();
  const { timeAndDay } = useTicketFormatters();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { refund } = cancellation;
  const amount = formatPrice(cancellation.refundAmount);

  useEffect(() => {
    if (takeFocus) headingRef.current?.focus();
  }, [takeFocus]);

  return (
    <section
      aria-labelledby="cancel-status-heading"
      className="-mx-margin-mobile flex flex-col gap-lg bg-surface p-lg md:mx-0 md:p-xl"
    >
      {/* Read out when the refund moves on while the page waits for MoMo. */}
      <div aria-live="polite" className="flex flex-col gap-md">
        <h2 id="cancel-status-heading" ref={headingRef} tabIndex={-1} className="text-headline-sm text-ink outline-none">
          {t(`status.title.${refund}`)}
        </h2>
        <p className="max-w-reading-max text-body-md text-ink">{t(`status.body.${refund}`, { amount })}</p>
      </div>

      <dl className="flex flex-col gap-md border-t border-border pt-lg">
        <div className="flex items-center justify-between gap-md">
          <dt className="text-body-sm text-ink-muted">{t("status.refundStatus")}</dt>
          <dd>
            <RefundStateTag state={refund} />
          </dd>
        </div>
        <div className="flex items-center justify-between gap-md">
          <dt className="text-body-sm text-ink-muted">{t("status.ticketsLabel")}</dt>
          <dd>
            {cancellation.isOrderCancelled ? (
              <TicketStatusTag status="cancelled" />
            ) : (
              <span className="text-label-md text-ink">{t("status.ticketsInvalid")}</span>
            )}
          </dd>
        </div>
        <AmountRow label={t("refund.paid")}>{formatPrice(cancellation.paidAmount)}</AmountRow>
        <AmountRow label={t("status.rate")}>{formatRateBp(cancellation.refundRateBp)}</AmountRow>
        <AmountRow label={t("refund.amount")} isTotal>
          {amount}
        </AmountRow>
      </dl>

      <div className="flex flex-col gap-xs text-body-sm text-ink-subtle">
        <p>{t("status.requestedAt", timeAndDay(cancellation.requestedAt))}</p>
        {cancellation.updatedAt !== cancellation.requestedAt && (
          <p>{t("status.updatedAt", timeAndDay(cancellation.updatedAt))}</p>
        )}
        {cancellation.isInProgress && <p className="text-ink-muted">{t("status.polling")}</p>}
      </div>

      <div className="flex flex-col gap-sm sm:flex-row sm:flex-wrap sm:items-center sm:gap-md">
        <ButtonLink href={ticketDetailPath(ticketId)} variant="secondary">
          {t("status.viewTicket")}
        </ButtonLink>
        <Link
          href={ROUTES.myTickets}
          className="inline-flex min-h-tap-min items-center px-sm text-label-md text-ink underline underline-offset-4"
        >
          {t("status.myTickets")}
        </Link>
      </div>
    </section>
  );
}
