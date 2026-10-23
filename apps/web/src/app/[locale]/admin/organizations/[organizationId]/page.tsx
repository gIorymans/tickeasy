import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { OrganizationDetailPage } from "@/components/admin/organizations/organization-detail-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("organizationDetail");
export const instant = false;

interface PageProps {
  params: Promise<{ organizationId: string }>;
}

/** Screen Chi tiết tổ chức (TASK 13); also opened from the global search. */
export default async function Page({ params }: PageProps) {
  await resolvePageLocale();
  const { organizationId } = await params;
  return <OrganizationDetailPage id={organizationId} />;
}
