import { AdminPendingPage } from "@/components/admin/admin-page";
import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("eventReviews");
export const instant = false;

/** Built in TASK 08 and TASK 09; opened from the global search. */
export default async function Page() {
  await resolvePageLocale();
  return <AdminPendingPage pageKey="eventReviews" />;
}
