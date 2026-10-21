"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import type { CancelAction } from "@/hooks/use-cancel-ticket";
import type { CancellationQuote } from "@/types/ticket";
import { AmountRow } from "./amount-row";
import { CancelConfirmDialog } from "./cancel-confirm-dialog";

const HOURS_PER_DAY = 24;

/** "Yêu cầu trước giờ diễn ít nhất 14 ngày" for the tier the gateway applied. */
function useTierHint(minHours: number | null): string | undefined {
  const t = useTranslations("CancelTicket.refund");
  if (minHours === null || minHours <= 0) return undefined;
  return minHours % HOURS_PER_DAY === 0
    ? t("tierDays", { days: minHours / HOURS_PER_DAY })
    : t("tierHours", { hours: minHours });
}

/** When the applied rate ends and what comes after it, as the gateway announced. */
function NextTierNote({ nextTier }: { nextTier: NonNullable<CancellationQuote["nextTier"]> }) {
  const t = useTranslations("CancelTicket.refund");
  const { describeDate, formatTime, formatRateBp } = useEventFormatters();
  const values = { time: formatTime(nextTier.startsAt), date: describeDate(nextTier.startsAt).shortDate };

  return (
    <p className="text-label-md text-ink">
      {nextTier.refundRateBp > 0
        ? t("nextLower", { ...values, rate: formatRateBp(nextTier.refundRateBp) })
        : t("nextNone", values)}
    </p>
  );
}

interface RefundPreviewProps {
  quote: CancellationQuote;
  action: CancelAction;
}

/**
 * "Số tiền hoàn" of a cancellable order: what was paid, the current rate and the refund, all as the
 * gateway computed them on the amount actually paid (discount-promotion-business 4.1), then when the
 * rate drops, the voucher rule, where the money goes and the request button.
 */
export function RefundPreview({ quote, action }: RefundPreviewProps) {
  const t = useTranslations("CancelTicket.refund");
  const { formatPrice, formatRateBp } = useEventFormatters();
  const tierHint = useTierHint(quote.appliedMinHours);
  const [isDialogOpen, setDialogOpen] = useState(false);

  return (
    <section aria-labelledby="cancel-refund-heading" className="flex flex-col gap-md">
      <h2 id="cancel-refund-heading" className="text-headline-md text-ink">
        {t("heading")}
      </h2>
      <div className="-mx-margin-mobile flex flex-col gap-lg bg-surface p-lg md:mx-0 md:p-xl">
        <dl className="flex flex-col gap-md">
          <AmountRow label={t("paid")}>{formatPrice(quote.paidAmount)}</AmountRow>
          <AmountRow label={t("rate")} hint={tierHint}>
            {formatRateBp(quote.refundRateBp)}
          </AmountRow>
          <AmountRow label={t("retained")}>{formatPrice(quote.retainedAmount)}</AmountRow>
          <div className="h-px bg-border" aria-hidden />
          <AmountRow label={t("amount")} isTotal>
            {formatPrice(quote.refundAmount)}
          </AmountRow>
        </dl>
        <div className="flex flex-col gap-sm">
          {quote.nextTier && <NextTierNote nextTier={quote.nextTier} />}
          <p className="text-body-sm text-ink">{t("momo")}</p>
          {quote.voucherCode && (
            <p className="text-body-sm text-ink">
              {t.rich("voucher", {
                code: quote.voucherCode,
                // Codes are read out to support, so 0 and O must not look alike (DESIGN.md code-md).
                mono: (chunks) => <span className="font-mono text-code-md">{chunks}</span>,
              })}
            </p>
          )}
          <p className="text-body-sm text-ink-muted">{t("basis")}</p>
        </div>
        <Button
          className="w-full md:w-auto md:self-start"
          disabled={action.isSubmitting}
          onClick={() => {
            action.clearFeedback();
            setDialogOpen(true);
          }}
        >
          {t("request")}
        </Button>
      </div>
      <CancelConfirmDialog
        isOpen={isDialogOpen && !action.isDone && action.rejection === null}
        onClose={() => setDialogOpen(false)}
        ticketCount={quote.tickets.length}
        refundAmount={quote.refundAmount}
        action={action}
      />
    </section>
  );
}
