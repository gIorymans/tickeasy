import { useTranslations } from "next-intl";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import type { CheckoutPricing } from "@/types/checkout";

function PriceRow({ label, value, labelClassName }: { label: string; value: string; labelClassName?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-md">
      <dt className={labelClassName ?? "text-body-sm text-ink-muted"}>{label}</dt>
      <dd className="shrink-0 text-price-md text-ink">{value}</dd>
    </div>
  );
}

/**
 * Stub totals from the gateway: Tạm tính, the discounts (group discount, voucher) and Tổng thanh
 * toán. There is no fee line: the buyer pays the ticket price only (DESIGN.md order summary).
 */
export function PriceBreakdown({ pricing }: { pricing: CheckoutPricing }) {
  const t = useTranslations("Booking.pricing");
  const { formatPrice } = useEventFormatters();
  const minus = (amount: number) => t("minus", { amount: formatPrice(amount) });

  const inactiveVoucher = pricing.voucher?.applicable === false ? pricing.voucher : null;

  return (
    <div className="flex flex-col gap-md">
      <dl className="flex flex-col gap-sm">
        <PriceRow label={t("subtotal")} value={formatPrice(pricing.subtotal)} />
        {pricing.groupDiscount > 0 && <PriceRow label={t("groupDiscount")} value={minus(pricing.groupDiscount)} />}
        {pricing.voucher && !inactiveVoucher && (
          <PriceRow label={t("voucherDiscount", { code: pricing.voucher.code })} value={minus(pricing.voucher.discount)} />
        )}
        <div className="mt-xs flex items-baseline justify-between gap-md border-t border-border pt-md">
          <dt className="text-label-lg text-ink">{t("total")}</dt>
          <dd className="shrink-0 text-price-lg text-ink">{formatPrice(pricing.payable)}</dd>
        </div>
      </dl>
      {inactiveVoucher && (
        <p role="status" className="bg-warning-surface p-md text-body-sm text-ink">
          {t("voucherInactive", { code: inactiveVoucher.code })}
        </p>
      )}
    </div>
  );
}
