import { useTranslations } from "next-intl";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import type { RefundPolicy } from "@/types/event-detail";
import { DetailSection } from "./detail-section";
import { REFUND_POLICY_SECTION_ID } from "./section-ids";

function RefundTable({ tiers }: { tiers: { minDaysBefore: number; refundPercent: number }[] }) {
  const t = useTranslations("EventDetail");
  const { formatRateBp } = useEventFormatters();
  // Tiers are sorted from the earliest deadline; past the last one nothing is refunded.
  const lastTier = tiers.at(-1);

  return (
    <div className="-mx-margin-mobile overflow-x-auto md:mx-0">
      <table className="w-full bg-surface text-left text-body-sm text-ink">
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className="p-lg text-label-md">
              {t("refundColumnWhen")}
            </th>
            <th scope="col" className="p-lg text-right text-label-md">
              {t("refundColumnRate")}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {tiers.map((tier) => (
            <tr key={tier.minDaysBefore}>
              <td className="p-lg">{t("refundTier", { days: tier.minDaysBefore })}</td>
              <td className="p-lg text-right text-price-md">{formatRateBp(tier.refundPercent * 100)}</td>
            </tr>
          ))}
          {lastTier && lastTier.minDaysBefore > 0 && (
            <tr>
              <td className="p-lg">{t("refundAfterLast", { days: lastTier.minDaysBefore })}</td>
              <td className="p-lg text-right">{t("refundNoRefund")}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The organizer's refund template (pricing-fee-business 5.1) and the platform guarantee
 * of a full refund when the event or a session is cancelled (6.1, 6.3). Always expanded:
 * it is part of the buying decision.
 */
export function RefundPolicySection({ policy }: { policy: RefundPolicy }) {
  const t = useTranslations("EventDetail");
  const hasTiers = policy.type === "TIME_BASED" && policy.tiers.length > 0;

  return (
    <DetailSection id={REFUND_POLICY_SECTION_ID} title={t("refundHeading")}>
      {hasTiers ? (
        <>
          <RefundTable tiers={policy.tiers} />
          <p className="text-body-sm text-ink-muted">{t("refundPaidBasis")}</p>
        </>
      ) : (
        <p className="text-body-md text-ink">{t("refundNone")}</p>
      )}
      <p className="text-label-md text-ink">{t("refundCancelled")}</p>
    </DetailSection>
  );
}
