import { resolvePageLocale } from "@/i18n/page-locale";
import { buildPageMetadata, PendingPage } from "@/components/feedback/pending-page";

export const generateMetadata = buildPageMetadata("termsOfUse");

export default async function TermsOfUsePage() {
  await resolvePageLocale();
  return <PendingPage titleKey="termsOfUse" />;
}
