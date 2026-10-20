import { useTranslations } from "next-intl";
import { REFUND_POLICY_SECTION_ID } from "@/components/event-detail/section-ids";
import { eventDetailPath } from "@/config/routes";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { Link } from "@/i18n/navigation";
import type { RefundPolicy } from "@/types/event-detail";

/**
 * Suggested in TASKS 08: the event's refund policy shown again, short, before payment. Uses the
 * wording of the event page; the full page opens in a new tab so the booking stays open.
 */
export function RefundPolicyBrief({ policy, eventSlug }: { policy: RefundPolicy; eventSlug: string }) {
  const t = useTranslations("EventDetail");
  const tBooking = useTranslations("Booking.refund");
  const { formatPercent } = useEventFormatters();
  const tiers = policy.type === "TIME_BASED" ? policy.tiers : [];
  const lastTier = tiers.at(-1);

  return (
    <section aria-labelledby="refund-brief-heading" className="flex flex-col gap-md">
      <h2 id="refund-brief-heading" className="text-headline-sm text-ink">
        {t("refundHeading")}
      </h2>
      <div className="-mx-margin-mobile flex flex-col gap-md bg-surface p-lg md:mx-0">
        {tiers.length > 0 ? (
          <ul className="flex flex-col divide-y divide-border">
            {tiers.map((tier) => (
              <li key={tier.minDaysBefore} className="flex items-baseline justify-between gap-md py-sm first:pt-0">
                <span className="text-body-sm text-ink">{t("refundTier", { days: tier.minDaysBefore })}</span>
                <span className="shrink-0 text-price-md text-ink">{formatPercent(tier.refundPercent)}</span>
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
        <Link
          href={`${eventDetailPath(eventSlug)}#${REFUND_POLICY_SECTION_ID}`}
          target="_blank"
          rel="noopener"
          className="inline-flex min-h-tap-min items-center self-start text-label-md text-ink underline underline-offset-4"
        >
          {tBooking("fullPolicy")}
          <span className="sr-only"> {tBooking("newTab")}</span>
        </Link>
      </div>
    </section>
  );
}
