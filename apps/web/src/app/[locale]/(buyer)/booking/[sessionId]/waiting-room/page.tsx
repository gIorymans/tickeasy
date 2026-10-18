import { resolvePageLocale } from "@/i18n/page-locale";
import { buildPageMetadata, PendingPage } from "@/components/feedback/pending-page";

export const generateMetadata = buildPageMetadata("waitingRoom");

/** The virtual waiting room is built in TASK 06; the event page already links here. */
export default async function WaitingRoomPage() {
  await resolvePageLocale();
  return <PendingPage titleKey="waitingRoom" />;
}
