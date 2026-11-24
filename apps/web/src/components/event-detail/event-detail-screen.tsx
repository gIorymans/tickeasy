import { EventPoster } from "@/components/events/event-poster";
import { Container } from "@/components/layout/container";
import type { PurchaseBlock, SessionOption, TicketClassOffer } from "@/lib/events/event-detail-state";
import type { EventDetail } from "@/types/event-detail";
import { EventFaqs } from "./event-faqs";
import { EventOverview } from "./event-overview";
import { EventPurchaseProvider } from "./event-purchase-context";
import { EventDescription, EventRules } from "./event-text-sections";
import { OrganizerSection } from "./organizer-section";
import { PurchaseBar, PurchasePanel } from "./purchase-controls";
import { RefundPolicySection } from "./refund-policy-section";
import { SessionList } from "./session-list";
import { TicketClassList } from "./ticket-class-list";
import { VenueSection } from "./venue-section";

interface EventDetailScreenProps {
  event: EventDetail;
  sessions: SessionOption[];
  offers: TicketClassOffer[];
  purchaseBlock: PurchaseBlock | null;
  fromPrice: number;
  initialSessionId: string | null;
}

/**
 * Event detail layout (DESIGN.md Layout). Phones: one column with the full-bleed banner and
 * a 72px purchase bar fixed at the bottom. Desktop (from 1024px): content 8/12 and a sticky
 * purchase column 4/12. Sessions and prices come before the description.
 */
export function EventDetailScreen({
  event,
  sessions,
  offers,
  purchaseBlock,
  fromPrice,
  initialSessionId,
}: EventDetailScreenProps) {
  return (
    <EventPurchaseProvider
      slug={event.slug}
      sessions={sessions}
      purchaseBlock={purchaseBlock}
      fromPrice={fromPrice}
      isWaitingRoomEnabled={event.isWaitingRoomEnabled}
      initialSessionId={initialSessionId}
    >
      <Container className="pb-3xl md:pt-xl lg:pt-2xl">
        <div className="grid gap-2xl lg:grid-cols-12 lg:gap-gutter-desktop">
          <div className="flex min-w-0 flex-col gap-2xl lg:col-span-8 lg:gap-3xl">
            <div className="flex flex-col gap-xl">
              <EventPoster
                bannerUrl={event.bannerUrl}
                categoryName={event.categoryName}
                sizes="(min-width: 1280px) 776px, (min-width: 1024px) 66vw, 100vw"
                isAboveFold
                className="-mx-margin-mobile rounded-none md:mx-0 md:rounded-md"
              />
              <EventOverview
                event={event}
                sessions={sessions}
                purchaseBlock={purchaseBlock}
                fromPrice={fromPrice}
              />
            </div>
            <SessionList />
            <TicketClassList offers={offers} maxTicketsPerAccount={event.maxTicketsPerAccount} />
            <EventDescription html={event.descriptionHtml} untranslatedLang={event.untranslatedLang} />
            <EventRules rules={event.rules} />
            <RefundPolicySection />
            <EventFaqs faqs={event.faqs} />
            <VenueSection venue={event.venue} />
            {event.organizer && <OrganizerSection organizer={event.organizer} />}
          </div>

          <aside className="hidden lg:col-span-4 lg:block">
            {/* Sticks below the 64px header while the content column scrolls. */}
            <div className="sticky top-[calc(var(--spacing-4xl)+var(--spacing-xl))]">
              <PurchasePanel />
            </div>
          </aside>
        </div>
      </Container>
      <PurchaseBar />
    </EventPurchaseProvider>
  );
}
