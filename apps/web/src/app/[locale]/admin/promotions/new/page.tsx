import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { PromotionEditorPage } from "@/components/admin/promotions/promotion-editor-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("promotionNew");
export const instant = false;

/** Screen Tạo mã giảm giá (TASK 17.2). */
export default async function Page() {
  await resolvePageLocale();
  return <PromotionEditorPage id={null} />;
}
