import { SettlementsPage } from "@/components/admin/settlements/settlements-page";
import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("settlements");

/** Screen Danh sách quyết toán (TASK 10). */
export default async function Page() {
  await resolvePageLocale();
  return <SettlementsPage />;
}
