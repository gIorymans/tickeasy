import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { DebtsPage } from "@/components/admin/debts/debts-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("debts");

/** Screen Danh sách công nợ (TASK 12). */
export default async function Page() {
  await resolvePageLocale();
  return <DebtsPage />;
}
