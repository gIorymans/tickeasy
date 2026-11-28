import { Suspense } from "react";
import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { RefundRequestsPage } from "@/components/admin/refund-requests/refund-requests-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("refundRequests");
export const instant = false;

/** Screen Hàng đợi yêu cầu hoàn tiền từ ban tổ chức. */
export default async function Page() {
  await resolvePageLocale();
  return (
    <Suspense>
      <RefundRequestsPage />
    </Suspense>
  );
}
