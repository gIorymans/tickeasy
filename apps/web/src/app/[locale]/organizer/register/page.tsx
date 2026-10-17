import { resolvePageLocale } from "@/i18n/page-locale";
import { buildPageMetadata, PendingPage } from "@/components/feedback/pending-page";

export const generateMetadata = buildPageMetadata("organizerRegistration");

export default async function OrganizerRegistrationPage() {
  await resolvePageLocale();
  return <PendingPage titleKey="organizerRegistration" />;
}
