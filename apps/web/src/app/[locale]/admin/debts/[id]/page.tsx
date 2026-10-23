import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { DebtDetailPage } from "@/components/admin/debts/debt-detail-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("debtDetail");
export const instant = false;

interface PageProps {
  params: Promise<{ id: string }>;
}

/** Screen Chi tiết công nợ (TASK 12). */
export default async function Page({ params }: PageProps) {
  await resolvePageLocale();
  const { id } = await params;
  return <DebtDetailPage id={id} />;
}
