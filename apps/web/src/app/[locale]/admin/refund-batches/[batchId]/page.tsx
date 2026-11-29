import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { RefundBatchPage } from "@/components/admin/refund-batches/refund-batch-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("refundBatch");
export const instant = false;

export default async function Page() {
  await resolvePageLocale();
  return <RefundBatchPage />;
}
