import { OrgPageContainer } from "@/components/organization/org-page";
import { InvitationScreen } from "@/components/organization/staff/invitation-screen";

/** Token-addressed invitation page remains reachable before the recipient joins an organization. */
export const instant = false;
export default async function Page({ params }: { params: Promise<{ invitationId: string }> }) {
  const { invitationId } = await params;
  return <OrgPageContainer><InvitationScreen invitationId={invitationId} /></OrgPageContainer>;
}
