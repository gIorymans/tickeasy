import { Suspense } from "react";
import { EventReviewsPage } from "@/components/admin/event-reviews/event-reviews-page";
import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("eventReviews");
export const instant = false;

/** Screen Hàng đợi duyệt sự kiện (TASK 07). */
export default async function Page() {
  await resolvePageLocale();
  return (
    <Suspense>
      <EventReviewsPage />
    </Suspense>
  );
}
