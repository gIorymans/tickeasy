"use client";

import { useTranslations } from "next-intl";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import type { CancellationTicket } from "@/types/ticket";

interface CancellationTicketListProps {
  tickets: CancellationTicket[];
  /** False when no request can be sent: the tickets are only listed, nothing says they will go. */
  isCancellable: boolean;
}

/** Zone, row and seat "printed on the ticket" (DESIGN.md `stub-meta`); null for a ticket without any. */
function SeatLine({ ticket }: { ticket: CancellationTicket }) {
  const t = useTranslations("CancelTicket.tickets");
  const parts = [
    ticket.zoneName,
    ticket.seatRow && t("row", { row: ticket.seatRow }),
    ticket.seatNumber && t("seat", { number: ticket.seatNumber }),
  ].filter((part): part is string => Boolean(part));
  if (parts.length === 0) return null;
  return <p className="text-stub-meta break-words text-ink">{parts.join(" · ")}</p>;
}

/**
 * "Vé sẽ bị hủy": every ticket of the order, since a buyer cancels the whole order and never a
 * single ticket (buyer-order-cancellation-flow 1.1).
 */
export function CancellationTicketList({ tickets, isCancellable }: CancellationTicketListProps) {
  const t = useTranslations("CancelTicket.tickets");
  const { formatPrice } = useEventFormatters();

  return (
    <section aria-labelledby="cancel-tickets-heading" className="flex flex-col gap-md">
      <h2 id="cancel-tickets-heading" className="text-headline-md text-ink">
        {t(isCancellable ? "heading" : "headingOrder")}
      </h2>
      {isCancellable && (
        <p className="max-w-reading-max text-body-sm text-ink-muted">{t("wholeOrder", { count: tickets.length })}</p>
      )}
      <ul className="-mx-margin-mobile flex flex-col divide-y divide-border bg-surface md:mx-0">
        {tickets.map((ticket) => (
          <li key={ticket.id} className="flex flex-wrap items-start justify-between gap-x-lg gap-y-sm p-lg">
            <div className="flex min-w-0 flex-col gap-xs">
              <p className="text-label-lg break-words text-ink">{ticket.className}</p>
              <SeatLine ticket={ticket} />
            </div>
            <p className="flex shrink-0 flex-col items-end gap-xs">
              <span className="text-label-sm text-ink-subtle">{t("paid")}</span>
              <span className="text-price-md text-ink">{formatPrice(ticket.paidPrice)}</span>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
