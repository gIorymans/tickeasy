import { Suspense } from "react";
import { BookingSkeleton } from "@/components/booking/booking-skeleton";
import { TicketSelectionScreen } from "@/components/booking/ticket-selection-screen";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { Container } from "@/components/layout/container";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildPageMetadata("bookingTickets");

/**
 * Booking step 1 "Chọn vé" (TASK 07), opened from "Chọn vé" on the event page or by the waiting
 * room when the buyer's turn comes. Under `/booking`, so guests are sent to sign-in first.
 */
export default async function BookingTicketsPage() {
  await resolvePageLocale();
  return (
    <Suspense
      fallback={
        <Container className="py-xl md:py-2xl">
          <BookingSkeleton />
        </Container>
      }
    >
      <TicketSelectionScreen />
    </Suspense>
  );
}
