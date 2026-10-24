import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { PromotionEditorPage } from "@/components/admin/promotions/promotion-editor-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("promotionEdit");
export const instant = false;

interface PageProps {
  params: Promise<{ id: string }>;
}

/** Screen Sửa mã giảm giá (TASK 17.2). */
export default async function Page({ params }: PageProps) {
  await resolvePageLocale();
  const { id } = await params;
  return <PromotionEditorPage id={id} />;
}
