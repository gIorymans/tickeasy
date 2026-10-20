import { Suspense } from "react";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { Container } from "@/components/layout/container";
import { TicketDetailScreen } from "@/components/ticket-detail/ticket-detail-screen";
import { TicketDetailSkeleton } from "@/components/ticket-detail/ticket-detail-skeleton";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildPageMetadata("ticketDetail");

/**
 * Ticket detail with the dynamic QR code (TASK 12). The ticket is read in the browser, so the page
 * shell holds no personal data and the offline wallet can serve it without network. The screen
 * reads the ticket id from the URL, so it renders inside a `<Suspense>` boundary.
 */
export default async function TicketDetailPage() {
  await resolvePageLocale();
  return (
    <Suspense
      fallback={
        <Container className="py-lg md:py-2xl">
          <TicketDetailSkeleton />
        </Container>
      }
    >
      <TicketDetailScreen />
    </Suspense>
  );
}
