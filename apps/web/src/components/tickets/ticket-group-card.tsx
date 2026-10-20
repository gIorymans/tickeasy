"use client";

import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { DateStub } from "@/components/events/date-stub";
import { ButtonLink } from "@/components/ui/button-link";
import { StubPerforation } from "@/components/ui/stub-perforation";
import { ticketDetailPath } from "@/config/routes";
import { useTicketFormatters } from "@/hooks/use-ticket-formatters";
import { Link } from "@/i18n/navigation";
import { firstOpenQrTicket, qrOpensAt, ticketDisplayStatus } from "@/lib/tickets/ticket-groups";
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
 * Seat line in `stub-meta`. It may wrap on phones (DESIGN.md Typography), but only between parts,
 * so "Hàng F" or "Ghế 12" never splits from its letter or number.
 */
function SeatLine({ parts }: { parts: SeatPart[] }) {
  return (
    <span className="text-stub-meta break-words text-ink">
      {parts.map((part, index) => (
        <span key={part.text}>
          {index > 0 && " · "}
          <span className={part.keepTogether ? "whitespace-nowrap" : undefined}>{part.text}</span>
        </span>
      ))}
    </span>
  );
}

interface TicketRowProps {
  ticket: Ticket;
  group: TicketGroup;
  now: number;
  /** Position among identical GA tickets of the order, e.g. "Vé 1/2"; null when seats tell them apart. */
  numberLabel: string | null;
}

/** One ticket of the stub, opening its detail (QR code or the state shown instead). */
function TicketRow({ ticket, group, now, numberLabel }: TicketRowProps) {
  const t = useTranslations("MyTickets.card");
  const { timeAndDay } = useTicketFormatters();
  const seatParts = useSeatParts(ticket);
  const status = ticketDisplayStatus(ticket, group, now);

  return (
    <li>
      <Link
        href={ticketDetailPath(ticket.id)}
        className="flex min-h-tap-min items-center gap-md py-md hover:bg-neutral"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-xs">
          {/* The tag shares the class line, so the seat line below gets the full width. */}
          <span className="flex items-start justify-between gap-sm">
            <span className="flex min-w-0 flex-wrap items-center gap-x-sm gap-y-xs">
              <span className="text-label-md break-words text-ink">{ticket.className}</span>
              {numberLabel && <span className="text-label-sm text-ink-subtle">{numberLabel}</span>}
            </span>
            <TicketStatusTag status={status} />
          </span>
          {seatParts.length > 0 && <SeatLine parts={seatParts} />}
          {status === "used" && ticket.checkedInAt && (
            <span className="text-body-sm text-ink-subtle">{t("checkedInAt", timeAndDay(ticket.checkedInAt))}</span>
          )}
        </span>
        <ChevronRight aria-hidden size={20} strokeWidth={1.75} className="shrink-0 text-ink-subtle" />
        <span className="sr-only">{t("viewTicket")}</span>
      </Link>
    </li>
  );
}

/** Labels "Vé 1/2" for GA tickets of the same class that nothing else tells apart. */
function numberLabels(tickets: Ticket[], format: (index: number, total: number) => string): (string | null)[] {
  return tickets.map((ticket) => {
    if (ticket.seatNumber) return null;
    const same = tickets.filter(
      (other) => !other.seatNumber && other.className === ticket.className && other.zoneName === ticket.zoneName,
    );
    if (same.length < 2) return null;
    return format(same.indexOf(ticket) + 1, same.length);
  });
}

interface TicketGroupCardProps {
  group: TicketGroup;
  /** Gateway time, epoch milliseconds. */
  now: number;
  /**
   * Shows the "Mở mã QR" shortcut (sessions within the next 24 hours). `primary` for the nearest
   * one only, so the screen keeps a single yellow button (DESIGN.md Colors).
   */
  qrShortcut?: "primary" | "secondary" | null;
}

/**
 * `ticket-card` with the ticket stub shape, for the tickets of one order and one session. Body:
 * date block, event, session time, venue. Stub: each ticket with class, zone, row, seat and status
 * tag, plus the QR shortcut. The perforation runs across on phones and down on desktop, where the
 * stub moves to the right. Notices of a change or a cancellation sit above the ticket.
 */
export function TicketGroupCard({ group, now, qrShortcut = null }: TicketGroupCardProps) {
  const t = useTranslations("MyTickets.card");
  const { describeDate, formatTime, timeAndDay } = useTicketFormatters();
  const startDate = describeDate(group.session.startsAt);
  const headingId = `ticket-group-${group.key}`;
  const openTicket = qrShortcut ? firstOpenQrTicket(group, now) : null;
  const isLocked = group.tickets.some((ticket) => ticketDisplayStatus(ticket, group, now) === "locked");
  const labels = numberLabels(group.tickets, (index, total) => t("ticketNumber", { index, total }));

  return (
    <article aria-labelledby={headingId} className="flex flex-col gap-sm">
      <TicketNotices group={group} />
      <div className="flex flex-col rounded-md bg-surface md:flex-row">
        <div className="flex min-w-0 gap-lg p-[20px] md:flex-1">
          <div aria-hidden className="shrink-0">
            <DateStub date={startDate} extraSessionCount={0} />
          </div>
          <div className="flex min-w-0 flex-col gap-xs">
            <h3 id={headingId} className="text-headline-sm break-words text-ink">
              {group.event.name}
            </h3>
            {/* Date and time wrap as whole pieces: "7:30" never splits from "PM". */}
            <p className="text-stub-meta text-ink">
              <span className="whitespace-nowrap">{startDate.longDate}</span> ·{" "}
              <span className="whitespace-nowrap">{formatTime(group.session.startsAt)}</span>
            </p>
            <p className="text-body-sm break-words text-ink-subtle">
              {group.event.venueName} · {group.event.cityName}
            </p>
            <p className="text-body-sm text-ink-subtle">{t("ticketCount", { count: group.tickets.length })}</p>
          </div>
        </div>
        <StubPerforation orientation="responsive" />
        <div className="flex flex-col gap-md px-[20px] pt-sm pb-[20px] md:w-2/5 md:pt-[20px]">
          <ul aria-label={t("ticketsLabel")} className="flex flex-col divide-y divide-border">
            {group.tickets.map((ticket, index) => (
              <TicketRow
                key={ticket.id}
                ticket={ticket}
                group={group}
                now={now}
                numberLabel={labels[index] ?? null}
              />
            ))}
          </ul>
          {isLocked && !group.isCancelled && (
            <p className="text-body-sm text-ink-muted">{t("qrOpensAt", timeAndDay(qrOpensAt(group)))}</p>
          )}
          {openTicket && qrShortcut && (
            <ButtonLink
              href={ticketDetailPath(openTicket.id)}
              variant={qrShortcut}
              aria-label={t("openQrLabel", { event: group.event.name })}
              className="w-full"
            >
              {t("openQr")}
            </ButtonLink>
          )}
        </div>
      </div>
    </article>
  );
}
