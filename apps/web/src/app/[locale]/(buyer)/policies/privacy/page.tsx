import { resolvePageLocale } from "@/i18n/page-locale";
import { buildPageMetadata, PendingPage } from "@/components/feedback/pending-page";

export const generateMetadata = buildPageMetadata("privacyPolicy");

export default async function PrivacyPolicyPage() {
  await resolvePageLocale();
  return <PendingPage titleKey="privacyPolicy" />;
}
