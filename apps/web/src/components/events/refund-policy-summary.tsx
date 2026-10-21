import { useTranslations } from "next-intl";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import type { RefundPolicy } from "@/types/event-detail";

/**
 * Short form of a refund policy (pricing-fee-business 5.1, 6): the tiers with their rate, or "no
 * refund", plus the full refund when the event or session is cancelled. Wording of the event page;
 * shared by booking step 2 and the ticket detail.
 */
export function RefundPolicySummary({ policy }: { policy: RefundPolicy }) {
  const t = useTranslations("EventDetail");
  const { formatRateBp } = useEventFormatters();
  const tiers = policy.type === "TIME_BASED" ? policy.tiers : [];
  const lastTier = tiers.at(-1);

  return (
    <>
      {tiers.length > 0 ? (
        <ul className="flex flex-col divide-y divide-border">
          {tiers.map((tier) => (
            <li key={tier.minDaysBefore} className="flex items-baseline justify-between gap-md py-sm first:pt-0">
              <span className="text-body-sm text-ink">{t("refundTier", { days: tier.minDaysBefore })}</span>
              <span className="shrink-0 text-price-md text-ink">{formatRateBp(tier.refundPercent * 100)}</span>
            </li>
          ))}
          {lastTier && lastTier.minDaysBefore > 0 && (
            <li className="flex items-baseline justify-between gap-md py-sm">
              <span className="text-body-sm text-ink">{t("refundAfterLast", { days: lastTier.minDaysBefore })}</span>
              <span className="shrink-0 text-body-sm text-ink">{t("refundNoRefund")}</span>
            </li>
          )}
        </ul>
      ) : (
        <p className="text-body-sm text-ink">{t("refundNone")}</p>
      )}
      {tiers.length > 0 && <p className="text-body-sm text-ink-muted">{t("refundPaidBasis")}</p>}
      <p className="text-label-md text-ink">{t("refundCancelled")}</p>
    </>
  );
}
