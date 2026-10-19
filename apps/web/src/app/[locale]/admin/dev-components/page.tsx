import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import { DisplayDemo } from "@/components/dev/admin-components/display-demo";
import { DEV_REVIEW_PATH } from "@/components/dev/admin-components/dev-paths";
import { QueueDemo } from "@/components/dev/admin-components/queue-demo";
import { Link } from "@/i18n/navigation";
import { resolvePageLocale } from "@/i18n/page-locale";

export const metadata: Metadata = { title: "Thành phần dùng chung (dev)", robots: { index: false } };

/**
 * Dev-only showcase of the shared admin components (ADMIN_TASKS.md TASK 02) inside the admin
 * chrome, with mock data. Production builds answer 404; remove once real screens use them.
 */
export default async function DevAdminComponentsPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  await resolvePageLocale();
  return (
    <AdminPage>
      <AdminPageHeader
        title="Thành phần dùng chung"
        description="Trang thử nghiệm, chỉ có khi chạy npm run dev. Dữ liệu là mock."
      />
      <p className="text-admin-body-md">
        <Link href={DEV_REVIEW_PATH} className="text-admin-ink underline underline-offset-4">
          Mở trang duyệt mẫu: panel quyết định, giấy tờ, so sánh thay đổi, nhật ký thao tác
        </Link>
      </p>
      {/* The queue reads its view from the query string, known only at request time. */}
      <Suspense fallback={<p role="status" className="text-admin-body-md text-admin-ink-muted">Đang tải...</p>}>
        <QueueDemo />
      </Suspense>
      <DisplayDemo />
    </AdminPage>
  );
}
