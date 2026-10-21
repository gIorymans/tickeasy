import { useTranslations } from "next-intl";
import { REFUND_POLICY_SECTION_ID } from "@/components/event-detail/section-ids";
import { RefundPolicySummary } from "@/components/events/refund-policy-summary";
import { eventDetailPath } from "@/config/routes";
import { Link } from "@/i18n/navigation";
import type { RefundPolicy } from "@/types/event-detail";

/**
 * Suggested in TASKS 08: the event's refund policy shown again, short, before payment. Uses the
 * wording of the event page; the full page opens in a new tab so the booking stays open.
 */
export function RefundPolicyBrief({ policy, eventSlug }: { policy: RefundPolicy; eventSlug: string }) {
  const t = useTranslations("EventDetail");
  const tBooking = useTranslations("Booking.refund");

  return (
    <section aria-labelledby="refund-brief-heading" className="flex flex-col gap-md">
      <h2 id="refund-brief-heading" className="text-headline-sm text-ink">
        {t("refundHeading")}
      </h2>
      <div className="-mx-margin-mobile flex flex-col gap-md bg-surface p-lg md:mx-0">
        <RefundPolicySummary policy={policy} />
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
