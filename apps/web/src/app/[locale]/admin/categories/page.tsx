import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { CategoriesPage } from "@/components/admin/categories/categories-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("categories");
export const instant = false;

/** Screen Danh mục (TASK 15). */
export default async function Page() {
  await resolvePageLocale();
  return <CategoriesPage />;
}
