import { useTranslations } from "next-intl";
import { StubPerforation } from "@/components/ui/stub-perforation";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import type { BuyerOrderDto } from "@/types/order";

const STAMPS: Partial<
  Record<
    BuyerOrderDto["status"],
    { label: "status.PAID" | "status.CANCELLED"; className: string }
  >
> = {
  PAID: { label: "status.PAID", className: "border-success text-success" },
  CANCELLED: {
    label: "status.CANCELLED",
    className: "border-danger text-danger",
  },
};

/** Server-priced totals on an order stub; no fees are added to the buyer's payment. */
export function OrderPaymentSummary({ order }: { order: BuyerOrderDto }) {
  const t = useTranslations("Orders");
  const { formatPrice } = useEventFormatters();
  const stamp = STAMPS[order.status];
  return (
    <section
      aria-labelledby="order-total-heading"
      className="overflow-hidden rounded-md bg-surface"
    >
      <div className="flex flex-col gap-lg p-xl">
        <h2 id="order-total-heading" className="text-headline-sm text-ink">
          {t("paymentSummary")}
        </h2>
        <dl className="flex flex-col gap-md text-body-sm">
          <Amount
            label={t("subtotal")}
            value={formatPrice(order.pricing.subtotal_amount)}
          />
          <Amount
            label={t("discount")}
            value={formatPrice(order.pricing.discount_amount)}
          />
        </dl>
        {order.pricing.voucher && (
          <p className="text-body-sm text-ink-muted">
            {t("voucher")}{" "}
            <span className="font-mono text-code-md break-all">
              {order.pricing.voucher.code}
            </span>
          </p>
        )}
      </div>
      <StubPerforation />
      <div className="relative p-xl">
        {stamp && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute right-xl top-1/2 -translate-y-1/2 -rotate-6 select-none rounded-sm border-2 px-md py-xs text-label-md font-bold uppercase tracking-widest opacity-30 ${stamp.className}`}
          >
            {t(stamp.label)}
          </span>
        )}
        <dl className="relative">
          <Amount
            label={t("totalPaid")}
            value={formatPrice(order.pricing.payable_amount)}
            strong
          />
        </dl>
        {stamp && <span className="sr-only">{t(stamp.label)}</span>}
      </div>
    </section>
  );
}

function Amount({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-sm">
      <dt className={strong ? "text-label-md text-ink" : "text-ink-muted"}>
        {label}
      </dt>
      <dd
        className={
          strong
            ? "text-price-lg text-ink tabular-nums"
            : "text-ink tabular-nums"
        }
      >
        {value}
      </dd>
    </div>
  );
}
