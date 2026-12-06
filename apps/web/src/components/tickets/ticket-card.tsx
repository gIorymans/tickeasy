"use client";

import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { DateStub } from "@/components/events/date-stub";
import { ButtonLink } from "@/components/ui/button-link";
import { StubPerforation } from "@/components/ui/stub-perforation";
import { ticketDetailPath } from "@/config/routes";
import { useTicketFormatters } from "@/hooks/use-ticket-formatters";
import { Link } from "@/i18n/navigation";
import { formatDisplayCode } from "@/lib/format/display-code";
import { qrOpensAt, ticketDisplayStatus, venueLine } from "@/lib/tickets/ticket-groups";
import type { Ticket, TicketGroup } from "@/types/ticket";
import { TicketNotices } from "./ticket-notices";
import { TicketStatusTag } from "./ticket-status-tag";

interface SeatPart {
  text: string;
  /** Short labels such as "Ghế 12" never split from their number. */
  keepTogether: boolean;
}

/** Parts of "Khu A · Hàng F · Ghế 12"; GA tickets show their area only, or nothing. */
function useSeatParts(ticket: Ticket): SeatPart[] {
  const t = useTranslations("MyTickets.card");
  const parts: (SeatPart | null)[] = [
    // A zone name set by the organizer can be long, so it may wrap inside.
    ticket.zoneName ? { text: ticket.zoneName, keepTogether: false } : null,
    ticket.seatRow ? { text: t("row", { row: ticket.seatRow }), keepTogether: true } : null,
    ticket.seatNumber ? { text: t("seat", { number: ticket.seatNumber }), keepTogether: true } : null,
  ];
  return parts.filter((part): part is SeatPart => part !== null);
}

/**
 * Seat line in `stub-meta`, kept to one line so every card has the same height. A long zone name
 * set by the organizer is cut with an ellipsis; "Hàng F" and "Ghế 12" always stay whole. A ticket
 * without a seat still takes the line, empty.
 */
function SeatLine({ parts }: { parts: SeatPart[] }) {
  if (parts.length === 0) {
    return (
      <span aria-hidden className="text-stub-meta">
        &nbsp;
      </span>
    );
  }
  return (
    <span className="flex min-w-0 text-stub-meta whitespace-nowrap text-ink">
      {parts.map((part, index) => (
        <span key={part.text} className="contents">
          {index > 0 && <span className="shrink-0 whitespace-pre"> · </span>}
          <span
            title={part.keepTogether ? undefined : part.text}
            className={part.keepTogether ? "shrink-0" : "min-w-0 truncate"}
          >
            {part.text}
          </span>
        </span>
      ))}
    </span>
  );
}

interface TicketCardProps {
  /** A group holding exactly one ticket, with the event, session and notices of its order. */
  card: TicketGroup;
  /** Gateway time, epoch milliseconds. */
  now: number;
  /**
   * Shows the "Mở mã QR" shortcut (sessions within the next 24 hours). Every shortcut is yellow by
   * product decision, an agreed exception to the single yellow button of DESIGN.md Colors: the
   * tickets are peers, so none is styled as more important than another.
   */
  hasQrShortcut?: boolean;
}

/**
 * `ticket-card` with the ticket stub shape, for one ticket. Body: date block, event, session time,
 * venue. Stub: class, zone, row, seat and status tag (opening the ticket), the ticket code, and the
 * QR shortcut. The perforation runs across on phones and down on desktop, where the stub moves to
 * the right. Notices of a change or a cancellation sit above the ticket.
 *
 * Every card has the same height: names are one line with an ellipsis (the full text in `title`),
 * the seat line is always there, and the last slot is one button high whether it holds the QR
 * shortcut, a line of text or nothing.
 */
export function TicketCard({ card, now, hasQrShortcut = false }: TicketCardProps) {
  const t = useTranslations("MyTickets.card");
  const { describeDate, formatTime, timeAndDay } = useTicketFormatters();
  const ticket = card.tickets[0];
  const seatParts = useSeatParts(ticket);
  const status = ticketDisplayStatus(ticket, card, now);
  const startDate = describeDate(card.session.startsAt);
  const headingId = `ticket-${ticket.id}`;
  const venue = venueLine(card.event);

  let action: ReactNode = null;
  if (status === "valid" && hasQrShortcut) {
    action = (
      <ButtonLink
        href={ticketDetailPath(ticket.id)}
        variant="primary"
        aria-label={t("openQrLabel", { event: card.event.name })}
        className="w-full"
      >
        {t("openQr")}
      </ButtonLink>
    );
  } else if (status === "locked" && !card.isCancelled) {
    action = <p className="text-body-sm text-ink-muted">{t("qrOpensAt", timeAndDay(qrOpensAt(card)))}</p>;
  } else if (status === "used" && ticket.checkedInAt) {
    action = <p className="text-body-sm text-ink-subtle">{t("checkedInAt", timeAndDay(ticket.checkedInAt))}</p>;
  }

  return (
    <article aria-labelledby={headingId} className="flex flex-col gap-sm">
      <TicketNotices group={card} />
      <div className="flex flex-col rounded-md bg-surface md:flex-row">
        <div className="flex min-w-0 gap-lg p-[20px] md:flex-1">
          <div aria-hidden className="shrink-0">
            <DateStub date={startDate} extraSessionCount={0} />
          </div>
          <div className="flex min-w-0 flex-col gap-xs">
            <h3 id={headingId} title={card.event.name} className="truncate text-headline-sm text-ink">
              {card.event.name}
            </h3>
            {/* Date and time wrap as whole pieces: "7:30" never splits from "PM". */}
            <p className="text-stub-meta text-ink">
              <span className="whitespace-nowrap">{startDate.longDate}</span> ·{" "}
              <span className="whitespace-nowrap">{formatTime(card.session.startsAt)}</span>
            </p>
            <p title={venue} className="truncate text-body-sm text-ink-subtle">
              {venue}
            </p>
          </div>
        </div>
        <StubPerforation orientation="responsive" />
        <div className="flex flex-col gap-md px-[20px] pt-sm pb-[20px] md:w-2/5 md:pt-[20px]">
          <Link
            href={ticketDetailPath(ticket.id)}
            className="flex min-h-tap-min items-center gap-md py-xs hover:bg-neutral"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-xs">
              {/* The tag shares the class line, so the seat line below gets the full width. */}
              <span className="flex items-start justify-between gap-sm">
                <span title={ticket.className} className="min-w-0 truncate text-label-md text-ink">
                  {ticket.className}
                </span>
                <TicketStatusTag status={status} />
              </span>
              <SeatLine parts={seatParts} />
            </span>
            <ChevronRight aria-hidden size={20} strokeWidth={1.75} className="shrink-0 text-ink-subtle" />
            <span className="sr-only">{t("viewTicket")}</span>
          </Link>
          {/* The code staff type to look a ticket up by hand, as on the ticket detail. */}
          <p className="flex flex-col gap-xs border-t border-border pt-md">
            <span className="text-label-sm text-ink-subtle">{t("ticketCode")}</span>
            <span className="font-mono text-code-md break-all text-ink">{formatDisplayCode("ticket", ticket.id)}</span>
          </p>
          <div className="flex min-h-3xl items-center">{action}</div>
        </div>
      </div>
    </article>
  );
}
