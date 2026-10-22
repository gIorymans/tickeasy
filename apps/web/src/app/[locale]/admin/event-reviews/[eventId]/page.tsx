import { Suspense } from "react";
import { EventReviewWorkspace } from "@/components/admin/event-reviews/event-review-workspace";
import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("eventReviews");
export const instant = false;

/** Screen Duyệt sự kiện mới (TASK 08) & Thay đổi quan trọng (TASK 09). */
export default async function Page() {
  await resolvePageLocale();
  return (
    <Suspense>
      <EventReviewWorkspace />
    </Suspense>
  );
}
