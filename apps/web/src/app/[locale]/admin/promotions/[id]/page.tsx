import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { PromotionDetailPage } from "@/components/admin/promotions/promotion-detail-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("promotionDetail");
export const instant = false;

interface PageProps {
  params: Promise<{ id: string }>;
}

/** Screen Chi tiết mã giảm giá (TASK 17.3). */
export default async function Page({ params }: PageProps) {
  await resolvePageLocale();
  const { id } = await params;
  return <PromotionDetailPage id={id} />;
}
