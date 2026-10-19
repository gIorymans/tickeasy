import { EventTabPanel } from "@/components/organization/event-profile/event-tab-panel";
import { buildEventTabMetadata } from "@/components/organization/org-page-metadata";
import { resolvePageLocale } from "@/i18n/page-locale";

// Tab content renders only after the event profile layout has loaded the event in the browser.
export const instant = false;

export const generateMetadata = buildEventTabMetadata("sessions");

/** Sessions tab, built in TASK 11 and TASK 12. */
export default async function Page() {
  await resolvePageLocale();
  return <EventTabPanel tab="sessions" />;
}
