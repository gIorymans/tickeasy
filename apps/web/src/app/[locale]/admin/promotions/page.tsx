import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { PromotionsPage } from "@/components/admin/promotions/promotions-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("promotions");
export const instant = false;

/** Screen Mã giảm giá sàn (TASK 17). */
export default async function Page() {
  await resolvePageLocale();
  return <PromotionsPage />;
}
