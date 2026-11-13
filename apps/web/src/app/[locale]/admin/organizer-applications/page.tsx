import { Suspense } from "react";
import { OrganizerApplicationsPage } from "@/components/admin/organizer-applications/organizer-applications-page";
import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("organizerApplications");
export const instant = false;

/** Screen Hàng đợi hồ sơ ban tổ chức (TASK 04). */
export default async function Page() {
  await resolvePageLocale();
  return (
    <Suspense>
      <OrganizerApplicationsPage />
    </Suspense>
  );
}
