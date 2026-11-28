import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { RefundRequestReviewPage } from "@/components/admin/refund-requests/refund-request-review-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("refundRequestReview");
export const instant = false;

/** Screen Duyệt yêu cầu hoàn tiền từ ban tổ chức. */
export default async function Page() {
  await resolvePageLocale();
  return <RefundRequestReviewPage />;
}
