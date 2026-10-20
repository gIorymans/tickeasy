import { getTranslations } from "next-intl/server";
import { OrgPageContainer, OrgPendingPanel } from "@/components/organization/org-page";
import { buildOrgPageMetadata } from "@/components/organization/org-page-metadata";
import { resolvePageLocale } from "@/i18n/page-locale";
import { EventCreatorScreen } from "@/components/organization/event-creator/event-creator-screen";

export const generateMetadata = buildOrgPageMetadata("eventEditor");
export const instant = false;

/** Event creator (TASK 04 to 08), opened by "Gửi duyệt" and "Sửa và gửi lại" in the event header. */
export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  if (eventId === "new") return <EventCreatorScreen />;
  const locale = await resolvePageLocale();
  const t = await getTranslations({ locale, namespace: "OrgPages" });
  return (
    <OrgPageContainer>
      <OrgPendingPanel title={t("eventEditor")} />
    </OrgPageContainer>
  );
}
