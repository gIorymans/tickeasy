import { Suspense } from "react";
import { BookingPaymentScreen } from "@/components/booking/booking-payment-screen";
import { BookingSkeleton } from "@/components/booking/booking-skeleton";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { Container } from "@/components/layout/container";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildPageMetadata("bookingPayment");

/** Booking step 3 "Thanh toán": built in TASK 09; for now only the shared hold countdown. */
export default async function BookingPaymentPage() {
  await resolvePageLocale();
  return (
    <Suspense
      fallback={
        <Container className="py-xl md:py-2xl">
          <BookingSkeleton />
        </Container>
      }
    >
      <BookingPaymentScreen />
    </Suspense>
  );
}
