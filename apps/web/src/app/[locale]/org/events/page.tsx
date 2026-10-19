import { getTranslations } from "next-intl/server";
import { OrgPageContainer, OrgPendingPanel } from "@/components/organization/org-page";
import { buildOrgPageMetadata } from "@/components/organization/org-page-metadata";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildOrgPageMetadata("events");

/** Event list, the default workspace page, is built in TASK 03. */
export default async function Page() {
  const locale = await resolvePageLocale();
  const t = await getTranslations({ locale, namespace: "OrgPages" });
  return (
    <OrgPageContainer>
      <OrgPendingPanel title={t("events")} />
    </OrgPageContainer>
  );
}
