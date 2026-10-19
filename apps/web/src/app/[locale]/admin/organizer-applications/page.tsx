import { AdminPendingPage } from "@/components/admin/admin-page";
import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("organizerApplications");

/** Built in TASK 04 and TASK 05. */
export default async function Page() {
  await resolvePageLocale();
  return <AdminPendingPage pageKey="organizerApplications" />;
}
