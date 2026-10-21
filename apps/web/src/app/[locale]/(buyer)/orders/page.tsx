import { Suspense } from "react";
import { resolvePageLocale } from "@/i18n/page-locale";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { OrdersScreen } from "@/components/orders/orders-screen";
import { OrdersSkeleton } from "@/components/orders/orders-skeleton";
import { Container } from "@/components/layout/container";

export const generateMetadata = buildPageMetadata("orders");

export default async function OrdersPage() {
  await resolvePageLocale();
  return (
    <Suspense
      fallback={
        <Container className="py-xl">
          <OrdersSkeleton />
        </Container>
      }
    >
      <OrdersScreen />
    </Suspense>
  );
}
