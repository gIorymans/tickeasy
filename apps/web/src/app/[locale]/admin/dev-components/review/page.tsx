import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminPage } from "@/components/admin/admin-page";
import { ReviewDemo } from "@/components/dev/admin-components/review-demo";
import { resolvePageLocale } from "@/i18n/page-locale";

export const metadata: Metadata = { title: "Trang duyệt mẫu (dev)", robots: { index: false } };

/** Dev-only review workspace built from the shared admin components; `?id=` picks a mock application. */
export default async function DevAdminReviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  await resolvePageLocale();
  return (
    <AdminPage>
      <Suspense fallback={<p role="status" className="text-admin-body-md text-admin-ink-muted">Đang tải...</p>}>
        <ReviewDemo />
      </Suspense>
    </AdminPage>
  );
}
