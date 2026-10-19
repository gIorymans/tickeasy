import { AdminPendingPage } from "@/components/admin/admin-page";
import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("users");

/** Built in TASK 14. */
export default async function Page() {
  await resolvePageLocale();
  return <AdminPendingPage pageKey="users" />;
}
