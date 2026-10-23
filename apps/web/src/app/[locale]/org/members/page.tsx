import { OrgPageContainer, OrgCapabilityGate } from "@/components/organization/org-page";
import { StaffScreen } from "@/components/organization/staff/staff-screen";
import { buildOrgPageMetadata } from "@/components/organization/org-page-metadata";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildOrgPageMetadata("members");
export const instant = false;

export default async function Page() {
  await resolvePageLocale();
  return (
    <OrgPageContainer>
      <OrgCapabilityGate capability="manageMembers"><StaffScreen /></OrgCapabilityGate>
    </OrgPageContainer>
  );
}
