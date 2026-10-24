import { SettlementDetailScreen } from "@/components/organization/settlements/settlement-detail-screen";
import { OrgCapabilityGate } from "@/components/organization/org-page";
import { buildOrgPageMetadata } from "@/components/organization/org-page-metadata";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildOrgPageMetadata("settlements");
export const instant = false;

export default async function Page({ params }: PageProps<"/[locale]/org/settlements/[settlementId]">) {
  await resolvePageLocale();
  const { settlementId } = await params;
  return <OrgCapabilityGate capability="viewFinance"><SettlementDetailScreen reference={{ settlementId }} /></OrgCapabilityGate>;
}
