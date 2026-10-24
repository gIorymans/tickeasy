import { useTranslations } from "next-intl";
import { RefundPolicyLink } from "@/components/events/refund-policy-link";

/**
 * Suggested in TASKS 08: the refund policy recalled before payment. The policy opens in a new
 * tab so the booking and its hold timer stay open.
 */
export function RefundPolicyBrief() {
  const t = useTranslations("EventDetail");

  return (
    <section aria-labelledby="refund-brief-heading" className="flex flex-col gap-md">
      <h2 id="refund-brief-heading" className="text-headline-sm text-ink">
        {t("refundHeading")}
      </h2>
      <div className="-mx-margin-mobile flex flex-col bg-surface p-lg md:mx-0">
        <RefundPolicyLink opensInNewTab />
      </div>
    </section>
  );
}
