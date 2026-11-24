import { LegalDocument } from "@/components/legal/legal-document";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { TERMS_OF_USE } from "@/content/legal/terms";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildPageMetadata("termsOfUse");

export default async function TermsOfUsePage() {
  const locale = await resolvePageLocale();
  return <LegalDocument doc={TERMS_OF_USE[locale]} current="terms" />;
}
