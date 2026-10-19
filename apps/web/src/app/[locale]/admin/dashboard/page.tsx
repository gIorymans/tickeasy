import { AdminPendingPage } from "@/components/admin/admin-page";
import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("dashboard");

/** Built in TASK 20. */
export default async function Page() {
  await resolvePageLocale();
  return <AdminPendingPage pageKey="dashboard" />;
}
