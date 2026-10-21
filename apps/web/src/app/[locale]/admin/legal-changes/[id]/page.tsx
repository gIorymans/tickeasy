import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { LegalChangeReviewPage } from "@/components/admin/legal-changes/legal-change-review-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("legalChangeReview");
export const instant = false;

/** Screen Duyệt thay đổi pháp lý và tài khoản nhận tiền (TASK 06). */
export default async function Page() {
  await resolvePageLocale();
  return <LegalChangeReviewPage />;
}
