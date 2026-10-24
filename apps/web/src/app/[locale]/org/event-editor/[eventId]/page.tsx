import { buildOrgPageMetadata } from "@/components/organization/org-page-metadata";
import { EventCreatorScreen } from "@/components/organization/event-creator/event-creator-screen";

export const generateMetadata = buildOrgPageMetadata("eventEditor");
export const instant = false;

/** Event creator (TASK 04 to 08), opened by "Gửi duyệt" and "Sửa và gửi lại" in the event header. */
export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  return <EventCreatorScreen eventId={eventId} />;
}
