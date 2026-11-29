import type { CancellationQuoteApi, OrderCancellationApi } from "@/types/cancellation-api";
import type {
  CancellationBlockedReason,
  CancellationQuoteDto,
  CancellationStatus,
  OrderCancellationDto,
  OrderRefundStatus,
} from "@/types/ticket";

export const BLOCKED_REASONS: readonly CancellationBlockedReason[] = [
  "NON_REFUNDABLE",
  "PAST_LAST_TIER",
  "TICKET_CHECKED_IN",
  "CANCELLATION_IN_PROGRESS",
];

export function toBlockedReason(raw: string | null): CancellationBlockedReason | null {
  return BLOCKED_REASONS.find((item) => item === raw) ?? null;
}

export function toCancellationQuoteDtoFromApi(api: CancellationQuoteApi): CancellationQuoteDto {
  return {
    order_id: api.orderId,
    is_cancellable: api.isCancellable,
    blocked_reason: toBlockedReason(api.blockedReason),
    refund_base_amount: api.refundBaseAmount,
    refund_rate_bp: api.refundRateBp,
    refund_amount: api.refundAmount,
    retained_amount: api.retainedAmount,
    applied_min_hours_before_session: api.appliedMinHoursBeforeSession,
    next_tier: api.nextTier && {
      starts_at: api.nextTier.startsAt,
      refund_rate_bp: api.nextTier.refundRateBp,
    },
    voucher: api.voucher && { code: api.voucher.code, discount_amount: api.voucher.discountAmount },
    tickets: api.tickets.map((ticket) => ({
      id: ticket.ticketId ?? ticket.orderItemId,
      ticket_class_name: { vi: ticket.ticketClassName ?? "", en: ticket.ticketClassName ?? "" },
      zone_name: null,
      seat_row: null,
      seat_number: ticket.seatLabel,
      paid_price: ticket.paidPrice,
    })),
  };
}

export function toOrderCancellationDtoFromApi(api: OrderCancellationApi): OrderCancellationDto {
  return {
    id: api.id,
    order_id: api.orderId,
    status: api.status as CancellationStatus,
    order_status: api.orderStatus as OrderCancellationDto["order_status"],
    refund_status: api.refundStatus as OrderRefundStatus,
    refund_rate_bp: api.refundRateBp,
    refund_base_amount: api.refundBaseAmount,
    refund_amount: api.refundAmount,
    retained_amount: api.retainedAmount,
    failure_code: api.failureCode,
    requested_at: api.requestedAt,
    completed_at: api.completedAt,
    updated_at: api.updatedAt,
  };
}
