import { OrgCapabilityGate, OrgPageContainer } from "@/components/organization/org-page";
import { SettlementsScreen } from "@/components/organization/settlements/settlements-screen";
import { buildOrgPageMetadata } from "@/components/organization/org-page-metadata";

export const generateMetadata = buildOrgPageMetadata("settlements");

/** Organization settlement periods. Hidden from event managers by the capability gate. */
export default async function Page() {
  return (
    <OrgCapabilityGate capability="viewFinance">
      <OrgPageContainer>
        <SettlementsScreen />
      </OrgPageContainer>
    </OrgCapabilityGate>
  );
}
