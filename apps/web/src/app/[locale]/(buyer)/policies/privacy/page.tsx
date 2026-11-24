import { LegalDocument } from "@/components/legal/legal-document";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { PRIVACY_POLICY } from "@/content/legal/privacy";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildPageMetadata("privacyPolicy");

export default async function PrivacyPolicyPage() {
  const locale = await resolvePageLocale();
  return <LegalDocument doc={PRIVACY_POLICY[locale]} current="privacy" />;
}
