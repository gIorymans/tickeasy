import { useTranslations } from "next-intl";
import { RefundPolicyLink } from "@/components/events/refund-policy-link";
import { DetailSection } from "./detail-section";
import { REFUND_POLICY_SECTION_ID } from "./section-ids";

/** "Chính sách hoàn vé" on the event page; the policy itself lives on the policy page for now. */
export function RefundPolicySection() {
  const t = useTranslations("EventDetail");

  return (
    <DetailSection id={REFUND_POLICY_SECTION_ID} title={t("refundHeading")}>
      <RefundPolicyLink />
    </DetailSection>
  );
}
