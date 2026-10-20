import type { EventStatus, LocalizedTextDto } from "./catalog";
import type { RefundPolicy, RefundPolicyDto } from "./event-detail";
import type { RefundStatus } from "./payment";

// Assumed gateway payloads of "Vé của tôi" (FR26) and the QR credential (FR28). The ticket list is
// not specified in docs/03-architecture yet, so it is inferred from ticketing-service `tickets`
// (snapshot of order, session, class and seat), catalog `event_sessions` and payment `refunds`.
// The QR credential follows dynamic-qr-flow.md 1.1.

/** Values of ticketing-service `tickets.status`. */
export type TicketStatus = "VALID" | "CHECKED_IN" | "VOIDED";

/** Values of catalog-service `event_sessions.status`. */
export type SessionStatus = "SCHEDULED" | "CANCELLED" | "COMPLETED";

/** Assumed: why a refund was opened for the ticket (pricing-fee-business 5 to 7). */
export type RefundReason = "TICKET_CANCELLED" | "SESSION_CANCELLED" | "EVENT_CANCELLED" | "LATE_PAYMENT";

/** Which list the gateway answers: sessions not over yet, or sessions already over. */
export type TicketTimeframe = "upcoming" | "past";

/** Assumed: one ticket of `GET /api/v1/accounts/me/tickets`, owned by the signed-in buyer. */
export interface TicketDto {
  id: string;
  order_id: string;
  status: TicketStatus;
  /** Snapshot of the ticket class name when bought (`tickets.ticket_class_name`). */
  ticket_class_name: LocalizedTextDto;
  /** Assumed: seat map zone of a numbered seat, or the GA area; null when the class has none. */
  zone_name: LocalizedTextDto | null;
  /** Row and number of a numbered seat (`seats.row`, `seats.col`); null for GA tickets. */
  seat_row: string | null;
  seat_number: string | null;
  /** UTC ISO 8601: first successful check-in (`tickets.checked_in_at`). */
  checked_in_at: string | null;
  /** Latest refund of the ticket (`refunds`); null when none was opened. */
  refund: { status: RefundStatus; refund_amount: number; reason: RefundReason } | null;
  event: {
    id: string;
    slug: string;
    name: LocalizedTextDto;
    status: EventStatus;
    venue_name: LocalizedTextDto;
    city_name: LocalizedTextDto;
  };
  /** UTC ISO 8601 instants of the session the ticket is valid for (checkin-business 1.1). */
  session: { id: string; starts_at: string; ends_at: string; status: SessionStatus };
  /**
   * Assumed: the latest important change of the session time or venue that the organizer made and
   * the platform approved (event-management-business 1.1), while it is still recent. Null fields did
   * not change.
   */
  schedule_change: {
    previous_starts_at: string | null;
    previous_venue_name: LocalizedTextDto | null;
    /** UTC ISO 8601. */
    changed_at: string;
  } | null;
}

/** QR state decided by ticketing-service (dynamic-qr-flow.md 1.1). */
export type QrState = "ACTIVE" | "LOCKED" | "USED" | "VOIDED" | "EXPIRED";

/** `GET /api/v1/tickets/{ticketId}/qr-credential` (dynamic-qr-flow.md 1.1). */
export interface QrCredentialDto {
  qr_state: QrState;
  /** Only for `ACTIVE`. Sensitive: never logged (dynamic-qr-flow.md 2.3). */
  qr_key?: string;
  step_seconds?: number;
  /** UTC ISO 8601, `checkinClosesAt` of the session; only for `ACTIVE`. */
  valid_until?: string;
  /** UTC ISO 8601, `startsAt − 24h`; only for `LOCKED`. */
  available_at?: string;
  /** UTC ISO 8601; only for `USED`. */
  checked_in_at?: string;
}

/** What one ticket shows on its status tag (DESIGN.md Thẻ trạng thái). */
export type TicketDisplayStatus =
  /** QR is open: within 24 hours of the session and not used. */
  | "valid"
  /** QR opens 24 hours before the session. */
  | "locked"
  | "used"
  /** Voided without a completed refund. */
  | "cancelled"
  /** Voided and the refund reached MoMo. */
  | "refunded"
  /** The session is over and the ticket was never scanned. */
  | "expired";

/** One ticket localized for the current UI language. */
export interface Ticket {
  id: string;
  orderId: string;
  status: TicketStatus;
  className: string;
  zoneName: string | null;
  seatRow: string | null;
  seatNumber: string | null;
  checkedInAt: string | null;
  refund: { status: RefundStatus; amount: number } | null;
}

/** Tickets of one order for one session, shown as a single ticket stub. */
export interface TicketGroup {
  key: string;
  orderId: string;
  event: { id: string; slug: string; name: string; venueName: string; cityName: string };
  session: { id: string; startsAt: string; endsAt: string };
  /** The organizer cancelled the session or the whole event. */
  isCancelled: boolean;
  /** The whole event was cancelled, not only this session. */
  isEventCancelled: boolean;
  change: { previousStartsAt: string | null; previousVenueName: string | null } | null;
  tickets: Ticket[];
}

/** Refund of the cancelled tickets of one group, worst state first. */
export interface GroupRefundSummary {
  status: RefundStatus;
  amount: number;
  ticketCount: number;
}

/**
 * Assumed: `GET /api/v1/tickets/{ticketId}`, one ticket of the signed-in buyer with what the detail
 * screen shows besides the list fields (TASK 12). Not specified in docs/03-architecture yet: venue
 * address and location come from catalog `events.venue`, check-in times from `event_sessions`, the
 * recipient from ticketing `tickets.customer_*` and the policy from booking
 * `orders.refund_policy_snapshot` (the one the buyer accepted, not the event's current one).
 * @throws 404 `TICKET_NOT_FOUND`, 403 `TICKET_ACCESS_DENIED` like the QR credential
 */
export interface TicketDetailDto extends TicketDto {
  event: TicketDto["event"] & {
    venue_address: LocalizedTextDto;
    venue_location: { type: "Point"; coordinates: [longitude: number, latitude: number] };
  };
  session: TicketDto["session"] & {
    /** UTC ISO 8601, `event_sessions.checkinOpensAt`. */
    checkin_opens_at: string;
    /** UTC ISO 8601, `event_sessions.checkinClosesAt`. */
    checkin_closes_at: string;
  };
  /** Assumed: entry gate the organizer assigned to the ticket's zone; null when not assigned. */
  gate_name: LocalizedTextDto | null;
  /** Assumed: gate guidance the organizer published (FR16, FR36); null when none yet. */
  entry_instructions: LocalizedTextDto | null;
  /** Ticket recipient (`tickets.customer_name`, `tickets.customer_phone`). */
  recipient: { name: string | null; phone: string };
  refund_policy: RefundPolicyDto;
}

/** Assumed: why the gateway refuses a buyer cancellation right now (buyer-order-cancellation-flow 3). */
export type CancellationBlockedReason =
  /** The order's policy is "Không hoàn" (pricing-fee-business 5.1). */
  | "NON_REFUNDABLE"
  /** Past the last refund tier of the policy. */
  | "PAST_LAST_TIER"
  /** A ticket of the order was already scanned (ticketing-service 3.1). */
  | "TICKET_CHECKED_IN"
  /** The order already has a cancellation being processed. */
  | "CANCELLATION_IN_PROGRESS";

/**
 * Assumed subset of `GET /api/v1/orders/{orderId}/cancellation-quote` (buyer-order-cancellation-flow
 * 6): whether the buyer may ask to cancel now. The amounts it also answers belong to TASK 13.
 */
export interface CancellationQuoteDto {
  is_cancellable: boolean;
  /** Null when `is_cancellable`. */
  blocked_reason: CancellationBlockedReason | null;
}

/** Ticket detail localized for the current UI language. */
export interface TicketDetail {
  group: TicketGroup;
  ticket: Ticket;
  /**
   * False when the detail comes from the ticket list saved on the device (offline, the detail was
   * never opened online): only the fields of the list are known and the others are null.
   */
  isComplete: boolean;
  venueAddress: string | null;
  venueLocation: { latitude: number; longitude: number } | null;
  checkinOpensAt: string | null;
  checkinClosesAt: string | null;
  gateName: string | null;
  entryInstructions: string | null;
  recipient: { name: string | null; phone: string } | null;
  refundPolicy: RefundPolicy | null;
}
