import { Suspense } from "react";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { Container } from "@/components/layout/container";
import { PaymentResultScreen } from "@/components/payment-result/payment-result-screen";
import { PaymentResultSkeleton } from "@/components/payment-result/payment-result-skeleton";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildPageMetadata("paymentResult");

/**
 * Payment result (TASK 10): the page MoMo sends the browser back to after paying. Under `/orders`,
 * so a buyer whose session ended signs in and comes back here.
 */
export default async function PaymentResultPage() {
  await resolvePageLocale();
  return (
    <Suspense
      fallback={
        <Container className="py-xl md:py-2xl">
          <PaymentResultSkeleton />
        </Container>
      }
    >
      <PaymentResultScreen />
    </Suspense>
  );
}
