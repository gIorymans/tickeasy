import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { OrganizerApplicationReviewPage } from "@/components/admin/organizer-applications/organizer-application-review-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("organizerApplications");
export const instant = false;

/** Screen Duyệt hồ sơ ban tổ chức (TASK 05). */
export default async function Page() {
  await resolvePageLocale();
  return <OrganizerApplicationReviewPage />;
}
