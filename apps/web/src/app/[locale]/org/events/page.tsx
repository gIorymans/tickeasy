import { EventListScreen } from "@/components/organization/event-list/event-list-screen";
import { buildOrgPageMetadata } from "@/components/organization/org-page-metadata";

export const generateMetadata = buildOrgPageMetadata("events");

// Membership is loaded by the client shell before this page mounts, so the server cannot
// validate an instant navigation segment here (same boundary as the event profile).
export const instant = false;

/** Default workspace event ledger. */
export default function Page() {
  return <EventListScreen />;
}
