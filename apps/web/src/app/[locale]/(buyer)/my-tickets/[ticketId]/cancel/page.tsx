import { Suspense } from "react";
import { CancelTicketScreen } from "@/components/cancel-ticket/cancel-ticket-screen";
import { CancelTicketSkeleton } from "@/components/cancel-ticket/cancel-ticket-skeleton";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { Container } from "@/components/layout/container";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildPageMetadata("cancelTicket");

/**
 * "Yêu cầu hủy vé" (TASK 13), linked from the ticket detail. Everything is read in the browser, so
 * the page shell holds no personal data; the screen reads the ticket id from the URL inside a
 * `<Suspense>` boundary.
 */
export default async function CancelTicketPage() {
  await resolvePageLocale();
  return (
    <Suspense
      fallback={
        <Container className="py-lg md:py-2xl">
          <CancelTicketSkeleton />
        </Container>
      }
    >
      <CancelTicketScreen />
    </Suspense>
  );
}
