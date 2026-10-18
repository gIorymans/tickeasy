import { ApplicationStatusPage } from "@/components/organizer-registration/application-status-page";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildPageMetadata("organizerApplication");

/** Status of the organizer application (rule 3.3). */
export default async function OrganizerApplicationPage() {
  await resolvePageLocale();
  return <ApplicationStatusPage />;
}
