import { useTranslations } from "next-intl";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { cn } from "@/lib/cn";
import type { OrderRefundDto } from "@/types/order";

/** Refund ledger preserves failed and superseded requests as well as successful transfers. */
export function OrderRefunds({ refunds }: { refunds: OrderRefundDto[] }) {
  const t = useTranslations("Orders");
  const { formatDateTime, formatPrice } = useEventFormatters();
  return (
    <section
      aria-labelledby="order-refunds-heading"
      className="bg-surface p-lg md:p-xl"
    >
      <h2 id="order-refunds-heading" className="text-headline-md text-ink">
        {t("refundHistory")}
      </h2>
      {refunds.length === 0 ? (
        <p className="mt-lg text-body-sm text-ink-muted">{t("noRefunds")}</p>
      ) : (
        <ul className="mt-lg divide-y divide-border">
          {refunds.map((refund) => (
            <li
              key={refund.id}
              className="flex flex-col gap-md py-lg first:pt-0 last:pb-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-md">
                <p className="text-price-md text-ink tabular-nums">
                  {formatPrice(refund.refund_amount)}
                </p>
                <span
                  className={cn(
                    "rounded-sm px-sm py-xs text-label-sm",
                    refund.status === "SUCCESS"
                      ? "bg-success-surface text-success"
                      : refund.status === "FAILED"
                        ? "bg-danger-surface text-danger"
                        : "bg-neutral text-ink-muted",
                  )}
                >
                  {t(`refundStates.${refund.status}`)}
                </span>
              </div>
              <p className="text-body-md text-ink">
                {t(`refundReasons.${refund.reason}`)}
              </p>
              <p className="text-body-sm text-ink-subtle">
                {t("refundRequested", {
                  date: formatDateTime(refund.created_at),
                })}
              </p>
              {refund.completed_at && (
                <p className="text-body-sm text-ink-subtle">
                  {t("refundCompleted", {
                    date: formatDateTime(refund.completed_at),
                  })}
                </p>
              )}
              {refund.status === "FAILED" && (
                <p className="text-body-sm text-danger">
                  {t("refundFailedBody")}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
