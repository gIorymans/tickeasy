import type { AppLocale } from "@/i18n/routing";
import type {
  CancellationBlockedReason,
  CancellationQuote,
  CancellationQuoteDto,
  CancellationRefundState,
  CancellationStatus,
  OrderCancellation,
  OrderCancellationDto,
} from "@/types/ticket";

/** Cancellation states that still wait for the provider's refund answer. */
const IN_PROGRESS: ReadonlySet<CancellationStatus> = new Set(["PENDING", "PROCESSING"]);

/** Localizes the gateway quote; the amounts are shown as they are, never computed here. */
export function toCancellationQuote(dto: CancellationQuoteDto, locale: AppLocale): CancellationQuote {
  return {
    orderId: dto.order_id,
    isCancellable: dto.is_cancellable,
    blockedReason: dto.blocked_reason,
    paidAmount: dto.refund_base_amount,
    refundRateBp: dto.refund_rate_bp,
    refundAmount: dto.refund_amount,
    retainedAmount: dto.retained_amount,
    appliedMinHours: dto.applied_min_hours_before_session,
    nextTier: dto.next_tier ? { startsAt: dto.next_tier.starts_at, refundRateBp: dto.next_tier.refund_rate_bp } : null,
    voucherCode: dto.voucher?.code ?? null,
    tickets: dto.tickets.map((ticket) => ({
      id: ticket.id,
      className: ticket.ticket_class_name[locale],
      zoneName: ticket.zone_name?.[locale] ?? null,
      seatRow: ticket.seat_row,
      seatNumber: ticket.seat_number,
      paidPrice: ticket.paid_price,
    })),
  };
}

/**
 * Refund state read from both axes of the order (buyer-order-cancellation-flow 1.5): a refund still
 * `PENDING` does not mean the order is cancelled, and a cancelled order may have nothing to refund.
 */
function refundState(dto: OrderCancellationDto): CancellationRefundState {
  if (dto.status === "FAILED") return "failed";
  if (dto.status === "SUPERSEDED") return "superseded";
  if (dto.refund_status === "PARTIALLY_REFUNDED" || dto.refund_status === "FULLY_REFUNDED") return "refunded";
  if (dto.refund_amount === 0 && dto.status === "COMPLETED") return "none";
  return "pending";
}

export function toOrderCancellation(dto: OrderCancellationDto): OrderCancellation {
  return {
    status: dto.status,
    isOrderCancelled: dto.order_status === "CANCELLED",
    refund: refundState(dto),
    refundRateBp: dto.refund_rate_bp,
    paidAmount: dto.refund_base_amount,
    refundAmount: dto.refund_amount,
    requestedAt: dto.requested_at,
    updatedAt: dto.updated_at,
    isInProgress: IN_PROGRESS.has(dto.status),
  };
}

/**
 * The order has a cancellation the screen reports on. A `REJECTED` one left the order `PAID`, so
 * the quote decides again.
 */
export function isActiveCancellation(dto: OrderCancellationDto | null | undefined): dto is OrderCancellationDto {
  return dto !== null && dto !== undefined && dto.status !== "REJECTED";
}

const BLOCKED_REASONS: readonly CancellationBlockedReason[] = [
  "NON_REFUNDABLE",
  "PAST_LAST_TIER",
  "TICKET_CHECKED_IN",
  "CANCELLATION_IN_PROGRESS",
];

/** `details[0].blocked_reason` of a `BOOKING_CANCELLATION_REJECTED` answer, when it is a known one. */
export function rejectedReason(details: unknown[]): CancellationBlockedReason | null {
  const [detail] = details;
  if (typeof detail !== "object" || detail === null || !("blocked_reason" in detail)) return null;
  const reason = (detail as { blocked_reason: unknown }).blocked_reason;
  return BLOCKED_REASONS.find((item) => item === reason) ?? null;
}
