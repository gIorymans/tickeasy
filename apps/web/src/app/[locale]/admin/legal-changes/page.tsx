import { Suspense } from "react";
import { LegalChangesPage } from "@/components/admin/legal-changes/legal-changes-page";
import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("legalChanges");
export const instant = false;

/** Screen Hàng đợi Thay đổi pháp lý và tài khoản nhận tiền (TASK 06). */
export default async function Page() {
  await resolvePageLocale();
  return (
    <Suspense>
      <LegalChangesPage />
    </Suspense>
  );
}
