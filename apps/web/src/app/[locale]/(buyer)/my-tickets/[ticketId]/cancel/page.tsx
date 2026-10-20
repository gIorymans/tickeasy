import { buildPageMetadata, PendingPage } from "@/components/feedback/pending-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildPageMetadata("cancelTicket");

/** "Yêu cầu hủy vé", linked from the ticket detail and built in TASK 13. */
export default async function CancelTicketPage() {
  await resolvePageLocale();
  return <PendingPage titleKey="cancelTicket" />;
}
