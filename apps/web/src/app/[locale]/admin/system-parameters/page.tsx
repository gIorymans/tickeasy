import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { SystemParametersPage } from "@/components/admin/system-parameters/system-parameters-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("systemParameters");
export const instant = false;

/** Screen Tham số hệ thống (TASK 19). */
export default async function Page() {
  await resolvePageLocale();
  return <SystemParametersPage />;
}
