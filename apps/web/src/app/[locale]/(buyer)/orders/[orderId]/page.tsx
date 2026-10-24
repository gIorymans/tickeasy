import { Suspense } from "react";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { Container } from "@/components/layout/container";
import { OrderDetailScreen } from "@/components/orders/order-detail-screen";
import { OrdersSkeleton } from "@/components/orders/orders-skeleton";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildPageMetadata("orders");

/** Protected buyer detail, fetched in the browser without embedding personal data in the shell. */
export default async function OrderDetailPage() {
  await resolvePageLocale();
  return (
    <Suspense
      fallback={
        <Container className="py-xl">
          <OrdersSkeleton />
        </Container>
      }
    >
      <OrderDetailScreen />
    </Suspense>
  );
}
