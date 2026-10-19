import { RegistrationPage } from "@/components/organizer-registration/registration-page";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildPageMetadata("organizerRegistration");

/** Organizer registration (FR03): preconditions, then the five-step application. */
export default async function OrganizerRegistrationPage() {
  await resolvePageLocale();
  return <RegistrationPage />;
}
