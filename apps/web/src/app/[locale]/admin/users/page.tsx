import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { UsersPage } from "@/components/admin/users/users-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("users");
export const instant = false;

/** Screen Người dùng (TASK 14). */
export default async function Page() {
  await resolvePageLocale();
  return <UsersPage />;
}
