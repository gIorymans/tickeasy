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
    /** Null while Ticketing does not return it: the ticket payload only carries `eventId`. */
    slug: string | null;
    name: LocalizedTextDto;
    status: EventStatus | null;
    venue_name: LocalizedTextDto | null;
    city_name: LocalizedTextDto | null;
  };
  /**
   * UTC ISO 8601 instants of the session the ticket is valid for (checkin-business 1.1).
   * `checkin_closes_at` is null (or missing in a list saved on the device earlier) when the gateway
   * did not send it; the session end stands in for it then.
   */
  session: {
    id: string;
    starts_at: string;
    ends_at: string;
    status: SessionStatus | null;
    checkin_closes_at: string | null;
  };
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
  /** QR is open: from 24 hours before the session until check-in closes, and not used. */
  | "valid"
  /** QR opens 24 hours before the session. */
  | "locked"
  | "used"
  /** Voided without a completed refund. */
  | "cancelled"
  /** Voided and the refund reached MoMo. */
  | "refunded"
  /** Check-in of the session closed and the ticket was never scanned. */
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
  event: { id: string; slug: string | null; name: string; venueName: string; cityName: string };
  /** `checkinClosesAt`: after it the QR credential is `EXPIRED` (dynamic-qr-flow.md 1.1). */
  session: { id: string; startsAt: string; endsAt: string; checkinClosesAt: string };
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
    /** Null while the ticket detail does not return the venue. */
    venue_address: LocalizedTextDto | null;
    venue_location: { type: "Point"; coordinates: [longitude: number, latitude: number] } | null;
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
  /** Null while the ticket detail does not return the policy of its order. */
  refund_policy: RefundPolicyDto | null;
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

/** One ticket of the order the quote covers: every ticket of the order is cancelled together. */
export interface CancellationQuoteTicketDto {
  id: string;
  ticket_class_name: LocalizedTextDto;
  zone_name: LocalizedTextDto | null;
  seat_row: string | null;
  seat_number: string | null;
  /** `order_items.paid_price`: what the buyer paid for the ticket after the voucher. */
  paid_price: number;
}

/**
 * Assumed `GET /api/v1/orders/{orderId}/cancellation-quote` (buyer-order-cancellation-flow 1.2, 6):
 * whether the buyer may cancel the whole order now, the tier of `refund_policy_snapshot` that
 * applies and the amounts, all computed by Booking Service. Only for display: the gateway computes
 * the quote again when the request is sent. Amounts are integer VND.
 * @throws 404 `BOOKING_ORDER_NOT_FOUND`
 */
export interface CancellationQuoteDto {
  order_id: string;
  is_cancellable: boolean;
  /** Null when `is_cancellable`. */
  blocked_reason: CancellationBlockedReason | null;
  /** `orders.payable_amount`, what the buyer actually paid for the order. */
  refund_base_amount: number;
  /** Rate of the applied tier in basis points (7000 = 70%); 0 when nothing would be refunded. */
  refund_rate_bp: number;
  /** `refund_base_amount × refund_rate_bp / 10.000`, rounded HALF_UP by the gateway. */
  refund_amount: number;
  retained_amount: number;
  /** `minHoursBeforeSession` of the applied tier; null for `NON_REFUNDABLE` or past the last tier. */
  applied_min_hours_before_session: number | null;
  /**
   * When the applied rate ends and the rate after it; null when no tier applies. A rate of 0 means
   * the order can no longer be refunded after `starts_at` (UTC ISO 8601).
   */
  next_tier: { starts_at: string; refund_rate_bp: number } | null;
  /** Voucher used on the order; its use is not given back on a buyer cancellation. */
  voucher: { code: string; discount_amount: number } | null;
  tickets: CancellationQuoteTicketDto[];
}

/** Values of booking-service `order_cancellations.status` (buyer-order-cancellation-flow 5). */
export type CancellationStatus = "PENDING" | "PROCESSING" | "COMPLETED" | "REJECTED" | "FAILED" | "SUPERSEDED";

/** Values of booking-service `orders.refund_status` (buyer-order-cancellation-flow 5.1). */
export type OrderRefundStatus = "NONE" | "PENDING" | "PARTIALLY_REFUNDED" | "FULLY_REFUNDED";

/**
 * Assumed `data` of `POST /api/v1/orders/{orderId}/cancellations` (200 `COMPLETED`, 202 while the
 * refund runs) and of `GET /api/v1/orders/{orderId}/cancellation` (buyer-order-cancellation-flow 3,
 * 6). Mirrors `order_cancellations` with both state axes of the order (flow 1.5).
 * @throws GET 404 `BOOKING_CANCELLATION_NOT_FOUND` when the order has none; POST 422
 *   `BOOKING_CANCELLATION_REJECTED` with `details[0].blocked_reason`, 409 `BOOKING_CANCELLATION_EXISTS`
 */
export interface OrderCancellationDto {
  id: string;
  order_id: string;
  status: CancellationStatus;
  order_status: "PAID" | "CANCELLATION_PENDING" | "CANCELLED";
  refund_status: OrderRefundStatus;
  refund_rate_bp: number;
  refund_base_amount: number;
  refund_amount: number;
  retained_amount: number;
  /** Latest business failure that can be shown, e.g. a refused provider refund. */
  failure_code: string | null;
  /** UTC ISO 8601 instants. */
  requested_at: string;
  completed_at: string | null;
  updated_at: string;
}

/** One ticket of the order to cancel, localized. */
export interface CancellationTicket {
  id: string;
  className: string;
  zoneName: string | null;
  seatRow: string | null;
  seatNumber: string | null;
  paidPrice: number;
}

/** Cancellation quote localized for the current UI language. */
export interface CancellationQuote {
  orderId: string;
  isCancellable: boolean;
  blockedReason: CancellationBlockedReason | null;
  paidAmount: number;
  refundRateBp: number;
  refundAmount: number;
  retainedAmount: number;
  appliedMinHours: number | null;
  nextTier: { startsAt: string; refundRateBp: number } | null;
  voucherCode: string | null;
  tickets: CancellationTicket[];
}

/**
 * What the buyer sees of the money (DESIGN.md: "Đang hoàn", "Đã hoàn", "Thất bại"). `none`: the
 * order was cancelled without any amount to refund; `superseded`: the organizer's mandatory refund
 * took over the failed one.
 */
export type CancellationRefundState = "pending" | "refunded" | "failed" | "superseded" | "none";

export interface OrderCancellation {
  status: CancellationStatus;
  /** Order axis: `true` once the order is `CANCELLED` and its tickets are voided. */
  isOrderCancelled: boolean;
  refund: CancellationRefundState;
  refundRateBp: number;
  paidAmount: number;
  refundAmount: number;
  requestedAt: string;
  updatedAt: string;
  /** The refund is still running: the screen keeps asking the gateway. */
  isInProgress: boolean;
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
