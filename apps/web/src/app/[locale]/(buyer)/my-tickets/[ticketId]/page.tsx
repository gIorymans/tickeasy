import { resolvePageLocale } from "@/i18n/page-locale";
import { buildPageMetadata, PendingPage } from "@/components/feedback/pending-page";

export const generateMetadata = buildPageMetadata("ticketDetail");

/** Ticket detail with the dynamic QR code, built in TASK 12. */
export default async function TicketDetailPage() {
  await resolvePageLocale();
  return <PendingPage titleKey="ticketDetail" />;
}
