import { getTranslations } from "next-intl/server";
import { OrgCapabilityGate, OrgPageContainer, OrgPendingPanel } from "@/components/organization/org-page";
import { buildOrgPageMetadata } from "@/components/organization/org-page-metadata";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildOrgPageMetadata("organization");

/** The organization profile is built in TASK 18. Hidden from event managers (permission matrix 6.2). */
export default async function Page() {
  const locale = await resolvePageLocale();
  const t = await getTranslations({ locale, namespace: "OrgPages" });
  return (
    <OrgCapabilityGate capability="viewOrganizationProfile">
      <OrgPageContainer>
        <OrgPendingPanel title={t("organization")} />
      </OrgPageContainer>
    </OrgCapabilityGate>
  );
}
