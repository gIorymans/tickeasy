import { useTranslations } from "next-intl";
import { TicketClassInfo, TicketClassPrice } from "@/components/events/ticket-class-info";
import type { TicketClassOffer } from "@/lib/events/event-detail-state";
import { DetailSection } from "./detail-section";

function TicketClassRow({ offer }: { offer: TicketClassOffer }) {
  return (
    <li className="flex items-start justify-between gap-lg bg-surface p-lg">
      <TicketClassInfo offer={offer} />
      <TicketClassPrice offer={offer} />
    </li>
  );
}

interface TicketClassListProps {
  offers: TicketClassOffer[];
  maxTicketsPerAccount: number | null;
}

/** Ticket classes with zones and the price that applies now, plus the account limit. */
export function TicketClassList({ offers, maxTicketsPerAccount }: TicketClassListProps) {
  const t = useTranslations("EventDetail");

  return (
    <DetailSection id="event-ticket-classes" title={t("ticketClassesHeading")}>
      {offers.length === 0 ? (
        <p className="text-body-md text-ink-muted">{t("noTicketClasses")}</p>
      ) : (
        <ul className="-mx-margin-mobile divide-y divide-border md:mx-0">
          {offers.map((offer) => (
            <TicketClassRow key={offer.ticketClass.id} offer={offer} />
          ))}
        </ul>
      )}
      {/* Decides how many tickets to buy, so it stays visible rather than in an accordion. */}
      {maxTicketsPerAccount !== null && <p className="text-body-sm text-ink-muted">{t("accountLimit", { count: maxTicketsPerAccount })}</p>}
    </DetailSection>
  );
}
