import { resolvePageLocale } from "@/i18n/page-locale";
import { buildPageMetadata, PendingPage } from "@/components/feedback/pending-page";

export const generateMetadata = buildPageMetadata("refundPolicy");

export default async function RefundPolicyPage() {
  await resolvePageLocale();
  return <PendingPage titleKey="refundPolicy" />;
}
