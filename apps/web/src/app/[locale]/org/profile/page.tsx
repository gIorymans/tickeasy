import { OrgCapabilityGate } from "@/components/organization/org-page";
import { OrgProfileScreen } from "@/components/organization/profile/profile-screen";
import { buildOrgPageMetadata } from "@/components/organization/org-page-metadata";
import { resolvePageLocale } from "@/i18n/page-locale";

// The profile is a browser-backed workspace screen; opt out until its dynamic shell is split into
// a static heading and a Suspense boundary for the membership/profile query.
export const instant = false;

export const generateMetadata = buildOrgPageMetadata("organization");

/** Manager-only organization profile (permission matrix 6.2). */
export default async function Page() {
  await resolvePageLocale();
  return (
    <OrgCapabilityGate capability="viewOrganizationProfile">
      <OrgProfileScreen />
    </OrgCapabilityGate>
  );
}
