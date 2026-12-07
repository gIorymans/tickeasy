import { QR_OPEN_LEAD_MS } from "@/config/api";
import { matchesSearchTerm } from "@/lib/admin/search-match";
import type { AppLocale } from "@/i18n/routing";
import type { RefundStatus } from "@/types/payment";
import type {
  GroupRefundSummary,
  Ticket,
  TicketDisplayStatus,
  TicketDto,
  TicketGroup,
} from "@/types/ticket";

function toTicket(dto: TicketDto, locale: AppLocale): Ticket {
  return {
    id: dto.id,
    orderId: dto.order_id,
    status: dto.status,
    className: dto.ticket_class_name[locale],
    zoneName: dto.zone_name?.[locale] ?? null,
    seatRow: dto.seat_row,
    seatNumber: dto.seat_number,
    checkedInAt: dto.checked_in_at,
    refund: dto.refund ? { status: dto.refund.status, amount: dto.refund.refund_amount } : null,
  };
}

/**
 * Instant check-in of the ticket's session closes; the session end stands in when the gateway did not
 * send it (a list saved on the device by an earlier version has no such field).
 */
export function checkinClosesAt(dto: Pick<TicketDto, "session">): string {
  return dto.session.checkin_closes_at ?? dto.session.ends_at;
}

/**
 * Groups tickets by order and session (one ticket stub per purchase), keeping the gateway order of
 * tickets inside a group.
 * @param order `asc` for upcoming sessions (nearest first), `desc` for past ones (newest first)
 */
export function groupTickets(dtos: TicketDto[], locale: AppLocale, order: "asc" | "desc"): TicketGroup[] {
  const groups = new Map<string, TicketGroup>();
  for (const dto of dtos) {
    const key = `${dto.order_id}:${dto.session.id}`;
    const existing = groups.get(key);
    if (existing) {
      existing.tickets.push(toTicket(dto, locale));
      continue;
    }
    const change = dto.schedule_change;
    groups.set(key, {
      key,
      orderId: dto.order_id,
      event: {
        id: dto.event.id,
        slug: dto.event.slug,
        name: dto.event.name[locale],
        venueName: dto.event.venue_name?.[locale] ?? "",
        cityName: dto.event.city_name?.[locale] ?? "",
      },
      session: {
        id: dto.session.id,
        startsAt: dto.session.starts_at,
        endsAt: dto.session.ends_at,
        checkinClosesAt: checkinClosesAt(dto),
      },
      isCancelled: dto.session.status === "CANCELLED" || dto.event.status === "CANCELLED",
      isEventCancelled: dto.event.status === "CANCELLED",
      change: change
        ? {
            previousStartsAt: change.previous_starts_at,
            previousVenueName: change.previous_venue_name?.[locale] ?? null,
          }
        : null,
      tickets: [toTicket(dto, locale)],
    });
  }
  const direction = order === "asc" ? 1 : -1;
  return [...groups.values()].sort(
    (a, b) =>
      direction * (Date.parse(a.session.startsAt) - Date.parse(b.session.startsAt)) ||
      a.orderId.localeCompare(b.orderId),
  );
}

/**
 * One card per ticket for "Vé của tôi": each ticket keeps the event, session and notices of its
 * order, in the order of the groups.
 */
export function splitIntoTicketCards(groups: TicketGroup[]): TicketGroup[] {
  return groups.flatMap((group) => group.tickets.map((ticket) => ({ ...group, key: ticket.id, tickets: [ticket] })));
}

/** Cards whose ticket code or event name contains `term`, ignoring case and Vietnamese marks. */
export function filterTicketCards(cards: TicketGroup[], term: string): TicketGroup[] {
  if (!term.trim()) return cards;
  return cards.filter(
    (card) => matchesSearchTerm(card.event.name, term) || card.tickets.some((ticket) => matchesSearchTerm(ticket.id, term)),
  );
}

/** "Venue · City" with the parts the gateway did not send left out. */
export function venueLine(event: Pick<TicketGroup["event"], "venueName" | "cityName">): string {
  return [event.venueName, event.cityName].filter(Boolean).join(" · ");
}

/** Instant the QR code of a session opens: 24 hours before it starts (booking-reservation-business 3.1). */
export function qrOpensAt(group: { session: Pick<TicketGroup["session"], "startsAt"> }): number {
  return Date.parse(group.session.startsAt) - QR_OPEN_LEAD_MS;
}

/**
 * Status tag of one ticket. Voided tickets read "Đã hoàn tiền" once the refund reached MoMo and
 * "Đã hủy" before that; a valid ticket is "Chưa mở QR" until 24 hours before the session and
 * "Hết hạn" once check-in of the session has closed without a scan, the same windows as the QR
 * credential the ticket detail reads (dynamic-qr-flow.md 1.1).
 * @param now gateway time, epoch milliseconds
 */
export function ticketDisplayStatus(ticket: Ticket, group: TicketGroup, now: number): TicketDisplayStatus {
  if (ticket.status === "CHECKED_IN") return "used";
  if (ticket.status === "VOIDED") return ticket.refund?.status === "SUCCESS" ? "refunded" : "cancelled";
  if (Date.parse(group.session.checkinClosesAt) <= now) return "expired";
  return now < qrOpensAt(group) ? "locked" : "valid";
}

/** First ticket of the group whose QR code is open, for the "Mở mã QR" shortcut. */
export function firstOpenQrTicket(group: TicketGroup, now: number): Ticket | null {
  return group.tickets.find((ticket) => ticketDisplayStatus(ticket, group, now) === "valid") ?? null;
}

/**
 * Splits upcoming groups: those playing within the next 24 hours with a QR code to open go on top,
 * the others follow in session order. A session already on whose check-in has closed has no QR
 * code to open, so it leaves the top section.
 */
export function splitSoonGroups(groups: TicketGroup[], now: number): { soon: TicketGroup[]; later: TicketGroup[] } {
  const soon: TicketGroup[] = [];
  const later: TicketGroup[] = [];
  for (const group of groups) {
    (firstOpenQrTicket(group, now) ? soon : later).push(group);
  }
  return { soon, later };
}

// A failed refund needs the buyer's attention, a pending one is still on its way.
const REFUND_SEVERITY: Record<RefundStatus, number> = { FAILED: 2, PENDING: 1, SUCCESS: 0 };

/**
 * Refund of the voided tickets of a cancelled session: total amount and the least advanced state.
 * @returns null when no refund was opened yet
 */
export function groupRefundSummary(group: TicketGroup): GroupRefundSummary | null {
  const refunds = group.tickets.flatMap((ticket) => (ticket.refund ? [ticket.refund] : []));
  if (refunds.length === 0) return null;
  const status = refunds.reduce<RefundStatus>(
    (worst, refund) => (REFUND_SEVERITY[refund.status] > REFUND_SEVERITY[worst] ? refund.status : worst),
    "SUCCESS",
  );
  return {
    status,
    amount: refunds.reduce((sum, refund) => sum + refund.amount, 0),
    ticketCount: refunds.length,
  };
}

/**
 * Earliest future instant at which a ticket of the list changes its tag by itself (its QR code
 * opens), so the screen reads the list again then.
 * @param now gateway time, epoch milliseconds
 */
export function nextQrOpening(groups: TicketGroup[], now: number): number | null {
  const upcoming = groups
    .filter((group) => !group.isCancelled && group.tickets.some((ticket) => ticket.status === "VALID"))
    .map(qrOpensAt)
    .filter((instant) => instant > now);
  return upcoming.length > 0 ? Math.min(...upcoming) : null;
}
