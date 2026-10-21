import { Suspense } from "react";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { Container } from "@/components/layout/container";
import { MyTicketsScreen } from "@/components/tickets/my-tickets-screen";
import { MyTicketsSkeleton } from "@/components/tickets/my-tickets-skeleton";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildPageMetadata("myTickets");

/**
 * "Vé của tôi" (TASK 11). Tickets are read in the browser, so the page shell holds no personal data
 * and the offline wallet can serve it without network.
 */
export default async function MyTicketsPage() {
  await resolvePageLocale();
  return (
    <Suspense
      fallback={
        <Container className="py-xl md:py-2xl">
          <MyTicketsSkeleton />
        </Container>
      }
    >
      <MyTicketsScreen />
    </Suspense>
  );
}
