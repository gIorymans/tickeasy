import { DashboardPage } from "@/components/admin/dashboard/dashboard-page";
import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("dashboard");
// The period lives in the query string.
export const instant = false;

/** Screen Tổng quan (TASK 20). */
export default async function Page() {
  await resolvePageLocale();
  return <DashboardPage />;
}
