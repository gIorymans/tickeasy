import { AdminPendingPage } from "@/components/admin/admin-page";
import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { MockAdminRenderFailure } from "@/components/dev/mock-render-failure";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("inbox");

/** "Việc cần xử lý", the default page after sign-in; its tables are built in TASK 03. */
export default async function Page() {
  await resolvePageLocale();
  return (
    <>
      <MockAdminRenderFailure />
      <AdminPendingPage pageKey="inbox" />
    </>
  );
}
