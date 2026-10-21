import { AdminPendingPage } from "@/components/admin/admin-page";
import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("organizerApplications");

/** Screen Duyệt hồ sơ ban tổ chức (TASK 05). */
export default async function Page() {
  await resolvePageLocale();
  return <AdminPendingPage pageKey="organizerApplications" />;
}
