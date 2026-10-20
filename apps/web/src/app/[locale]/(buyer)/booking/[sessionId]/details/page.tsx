import { Suspense } from "react";
import { BookingDetailsScreen } from "@/components/booking/booking-details-screen";
import { BookingSkeleton } from "@/components/booking/booking-skeleton";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { Container } from "@/components/layout/container";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildPageMetadata("bookingDetails");

/** Booking step 2 "Thông tin": built in TASK 08; for now only the shared hold countdown. */
export default async function BookingDetailsPage() {
  await resolvePageLocale();
  return (
    <Suspense
      fallback={
        <Container className="py-xl md:py-2xl">
          <BookingSkeleton />
        </Container>
      }
    >
      <BookingDetailsScreen />
    </Suspense>
  );
}
