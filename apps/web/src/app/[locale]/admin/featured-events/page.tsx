import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { FeaturedEventsPage } from "@/components/admin/featured-events/featured-events-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("featuredEvents");
export const instant = false;

/** Screen Sự kiện nổi bật (TASK 16). */
export default async function Page() {
  await resolvePageLocale();
  return <FeaturedEventsPage />;
}
