import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { UserDetailPage } from "@/components/admin/users/user-detail-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("userDetail");
export const instant = false;

interface PageProps {
  params: Promise<{ userId: string }>;
}

/** Screen Chi tiết người dùng (TASK 14); also opened from the global search. */
export default async function Page({ params }: PageProps) {
  await resolvePageLocale();
  const { userId } = await params;
  return <UserDetailPage id={userId} />;
}
