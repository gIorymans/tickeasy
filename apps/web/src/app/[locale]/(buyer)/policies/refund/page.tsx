import { LegalDocument } from "@/components/legal/legal-document";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { REFUND_POLICY } from "@/content/legal/refund";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildPageMetadata("refundPolicy");

export default async function RefundPolicyPage() {
  const locale = await resolvePageLocale();
  return <LegalDocument doc={REFUND_POLICY[locale]} current="refund" />;
}
