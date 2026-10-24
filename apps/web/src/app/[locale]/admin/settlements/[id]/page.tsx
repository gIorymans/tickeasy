import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { SettlementDetailPage } from "@/components/admin/settlements/settlement-detail-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("settlementDetail");
export const instant = false;

interface PageProps {
  params: Promise<{ id: string }>;
}

/** Screen Chi tiết quyết toán (TASK 11). */
export default async function Page({ params }: PageProps) {
  await resolvePageLocale();
  const { id } = await params;
  return <SettlementDetailPage id={id} />;
}
