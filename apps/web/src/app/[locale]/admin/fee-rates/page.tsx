import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { FeeRatesPage } from "@/components/admin/fee-rates/fee-rates-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("feeRates");
export const instant = false;

/** Screen Tỷ lệ phí (TASK 18). */
export default async function Page() {
  await resolvePageLocale();
  return <FeeRatesPage />;
}
