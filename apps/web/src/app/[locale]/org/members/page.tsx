import { getTranslations } from "next-intl/server";
import { OrgPageContainer, OrgPendingPanel } from "@/components/organization/org-page";
import { buildOrgPageMetadata } from "@/components/organization/org-page-metadata";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildOrgPageMetadata("members");

/** Staff management is built in TASK 16. */
export default async function Page() {
  const locale = await resolvePageLocale();
  const t = await getTranslations({ locale, namespace: "OrgPages" });
  return (
    <OrgPageContainer>
      <OrgPendingPanel title={t("members")} />
    </OrgPageContainer>
  );
}
