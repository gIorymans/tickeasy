import { resolvePageLocale } from "@/i18n/page-locale";
import { buildPageMetadata, PendingPage } from "@/components/feedback/pending-page";

export const generateMetadata = buildPageMetadata("myTickets");

export default async function MyTicketsPage() {
  await resolvePageLocale();
  return <PendingPage titleKey="myTickets" />;
}
