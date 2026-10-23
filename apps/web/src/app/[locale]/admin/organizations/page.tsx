import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { OrganizationsPage } from "@/components/admin/organizations/organizations-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("organizations");
export const instant = false;

/** Screen Tổ chức (TASK 13). */
export default async function Page() {
  await resolvePageLocale();
  return <OrganizationsPage />;
}
