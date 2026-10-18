import { resolvePageLocale } from "@/i18n/page-locale";
import { buildPageMetadata, PendingPage } from "@/components/feedback/pending-page";

export const generateMetadata = buildPageMetadata("booking");

/** Booking step 1 "Chọn vé" is built in TASK 07; the event page already links here. */
export default async function BookingTicketsPage() {
  await resolvePageLocale();
  return <PendingPage titleKey="booking" />;
}
