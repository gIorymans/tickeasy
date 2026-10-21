import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import type { RefundPolicyDto } from "@/types/event-detail";
import type {
  CancellationBlockedReason,
  CancellationQuoteDto,
  CancellationStatus,
  OrderCancellationDto,
} from "@/types/ticket";
import {
  findMockCancellation,
  MOCK_PROVIDER_DELAY_MS,
  mockCancellationStatus,
  readCancellationOutcome,
  saveMockCancellation,
  type MockCancellationRecord,
} from "./cancellation-state.mock";
import { mockGetEventDetail } from "./event-detail.mock";
import { assertMockSession } from "./session.mock";
import { assertMockOnline, findMockOrder, type MockOrderSnapshot } from "./tickets.mock";

// Mock of the buyer cancellation of a whole order (buyer-order-cancellation-flow.md). The quote is
// judged on the event's policy (the order's snapshot in the gateway) and the time left before the
// session; what happens after the request comes from the outcome picked on /dev/mock.

const HOUR_MS = 3_600_000;
const BASIS_POINTS = 10_000;
/** Long enough to see "Đang gửi yêu cầu..." and try a second click. */
const CREATE_LATENCY_MS = 1_500;

export function mockCreateCancellationLatencyMs(): number {
  return CREATE_LATENCY_MS;
}

/** Tier the policy applies `hoursLeft` before the session, with the tier after it. */
function pickTier(
  policy: RefundPolicyDto,
  hoursLeft: number,
): { minHours: number; rateBp: number; next: { minHours: number; rateBp: number } | null } | null {
  if (policy.type === "NO_REFUND") return null;
  const tiers = [...policy.tiers]
    .map((tier) => ({ minHours: tier.min_days_before * 24, rateBp: tier.refund_percent * 100 }))
    .sort((a, b) => b.minHours - a.minHours);
  const index = tiers.findIndex((tier) => hoursLeft >= tier.minHours);
  const tier = tiers[index];
  if (!tier) return null;
  return { ...tier, next: tiers[index + 1] ?? null };
}

function blockedReason(order: MockOrderSnapshot, policy: RefundPolicyDto, hoursLeft: number): CancellationBlockedReason | null {
  if (findMockCancellation(order.orderId)) return "CANCELLATION_IN_PROGRESS";
  if (order.tickets.some((ticket) => ticket.status === "CHECKED_IN")) return "TICKET_CHECKED_IN";
  if (policy.type === "NO_REFUND") return "NON_REFUNDABLE";
  if (!pickTier(policy, hoursLeft)) return "PAST_LAST_TIER";
  return null;
}

function requireOrder(orderId: string): MockOrderSnapshot {
  const order = findMockOrder(orderId);
  if (!order) throw new ApiError(API_ERROR_CODES.orderNotFound, `Order ${orderId} not found`, 404);
  return order;
}

function computeQuote(order: MockOrderSnapshot, now: number): CancellationQuoteDto {
  const policy = mockGetEventDetail(order.slug).data.refund_policy;
  const hoursLeft = (order.startsAt - now) / HOUR_MS;
  // Tickets the organizer voided (session or event cancelled) are refunded in full elsewhere.
  const isVoided = order.tickets.every((ticket) => ticket.status === "VOIDED");
  const reason = isVoided ? null : blockedReason(order, policy, hoursLeft);
  const isCancellable = !isVoided && reason === null;
  const tier = isCancellable ? pickTier(policy, hoursLeft) : null;
  // A ticket already voided and refunded on its own is not part of what is left to cancel.
  const tickets = order.tickets.filter((ticket) => ticket.status !== "VOIDED");
  const base = tickets.reduce((sum, ticket) => sum + ticket.paid_price, 0);
  const rateBp = tier?.rateBp ?? 0;
  const refund = Math.round((base * rateBp) / BASIS_POINTS);

  return {
    order_id: order.orderId,
    is_cancellable: isCancellable,
    blocked_reason: reason,
    refund_base_amount: base,
    refund_rate_bp: rateBp,
    refund_amount: refund,
    retained_amount: base - refund,
    applied_min_hours_before_session: tier?.minHours ?? null,
    next_tier: tier
      ? {
          starts_at: new Date(order.startsAt - tier.minHours * HOUR_MS).toISOString(),
          refund_rate_bp: tier.next?.rateBp ?? 0,
        }
      : null,
    voucher: order.voucher ? { code: order.voucher.code, discount_amount: order.voucher.discountAmount } : null,
    tickets: (isVoided ? order.tickets : tickets).map((ticket) => ({
      id: ticket.id,
      ticket_class_name: ticket.ticket_class_name,
      zone_name: ticket.zone_name,
      seat_row: ticket.seat_row,
      seat_number: ticket.seat_number,
      paid_price: ticket.paid_price,
    })),
  };
}

/**
 * Mock of `GET /api/v1/orders/{orderId}/cancellation-quote`.
 * @throws ApiError `BOOKING_ORDER_NOT_FOUND` (404), network error offline
 */
export function mockGetCancellationQuote(orderId: string): ApiResponse<CancellationQuoteDto> {
  assertMockOnline();
  assertMockSession();
  return { data: computeQuote(requireOrder(orderId), Date.now()), meta: {} };
}

const ORDER_AXIS: Record<CancellationStatus, OrderCancellationDto["order_status"]> = {
  PENDING: "CANCELLATION_PENDING",
  PROCESSING: "CANCELLATION_PENDING",
  COMPLETED: "CANCELLED",
  REJECTED: "PAID",
  FAILED: "CANCELLATION_PENDING",
  SUPERSEDED: "CANCELLATION_PENDING",
};

function toDto(record: MockCancellationRecord): OrderCancellationDto {
  const now = Date.now();
  const status = mockCancellationStatus(record, now);
  const isRefunded = status === "COMPLETED" && record.refundAmount > 0;
  const refundStatus = isRefunded
    ? record.refundAmount === record.refundBaseAmount
      ? "FULLY_REFUNDED"
      : "PARTIALLY_REFUNDED"
    : record.refundAmount > 0
      ? "PENDING"
      : "NONE";
  const isFinal = status === "COMPLETED" || status === "FAILED";
  const settledAt = new Date(Math.min(now, record.requestedAt + MOCK_PROVIDER_DELAY_MS)).toISOString();
  return {
    id: record.id,
    order_id: record.orderId,
    status,
    order_status: ORDER_AXIS[status],
    refund_status: refundStatus,
    refund_rate_bp: record.refundRateBp,
    refund_base_amount: record.refundBaseAmount,
    refund_amount: record.refundAmount,
    retained_amount: record.refundBaseAmount - record.refundAmount,
    failure_code: status === "FAILED" ? "PAYMENT_REFUND_PROVIDER_REJECTED" : null,
    requested_at: new Date(record.requestedAt).toISOString(),
    completed_at: status === "COMPLETED" ? settledAt : null,
    updated_at: isFinal ? settledAt : new Date(record.requestedAt).toISOString(),
  };
}

/**
 * Mock of `GET /api/v1/orders/{orderId}/cancellation`.
 * @throws ApiError `BOOKING_CANCELLATION_NOT_FOUND` (404) when the order has none, network error offline
 */
export function mockGetOrderCancellation(orderId: string): ApiResponse<OrderCancellationDto> {
  assertMockOnline();
  assertMockSession();
  requireOrder(orderId);
  const record = findMockCancellation(orderId);
  if (!record) {
    throw new ApiError(API_ERROR_CODES.cancellationNotFound, `Order ${orderId} has no cancellation`, 404);
  }
  return { data: toDto(record), meta: {} };
}

/** Idempotency keys whose first attempt already failed in the `network-once` outcome. */
const failedOnceKeys = new Set<string>();

/**
 * Mock of `POST /api/v1/orders/{orderId}/cancellations`. Replaying the key answers the existing
 * cancellation; the quote is computed again at request time.
 * @throws ApiError `BOOKING_CANCELLATION_REJECTED` (422), `BOOKING_CANCELLATION_EXISTS` (409),
 *   500 in the `server-error` outcome, a network error once in `network-once`
 */
export function mockCreateOrderCancellation(orderId: string, idempotencyKey: string): ApiResponse<OrderCancellationDto> {
  assertMockOnline();
  assertMockSession();
  const order = requireOrder(orderId);
  const existing = findMockCancellation(orderId);
  if (existing) {
    if (existing.idempotencyKey === idempotencyKey) return { data: toDto(existing), meta: {} };
    throw new ApiError(API_ERROR_CODES.cancellationExists, `Order ${orderId} already has a cancellation`, 409);
  }

  const outcome = readCancellationOutcome();
  if (outcome === "network-once" && !failedOnceKeys.has(idempotencyKey)) {
    failedOnceKeys.add(idempotencyKey);
    throw new ApiError(API_ERROR_CODES.network, "Mock connection lost while sending", 0);
  }
  if (outcome === "server-error") throw new ApiError("BOOKING_UNAVAILABLE", "Mock cancellation failure", 503);
  if (outcome === "rejected") {
    throw new ApiError(API_ERROR_CODES.cancellationRejected, "Mock: a ticket was scanned", 422, [
      { blocked_reason: "TICKET_CHECKED_IN" },
    ]);
  }

  const now = Date.now();
  const quote = computeQuote(order, now);
  if (!quote.is_cancellable) {
    throw new ApiError(API_ERROR_CODES.cancellationRejected, "Mock: order not cancellable now", 422, [
      { blocked_reason: quote.blocked_reason },
    ]);
  }
  const record: MockCancellationRecord = {
    id: `${orderId.slice(0, 24)}ca${String(now).slice(-10)}`,
    orderId,
    idempotencyKey,
    outcome: outcome === "network-once" ? "refund-later" : outcome,
    requestedAt: now,
    refundRateBp: quote.refund_rate_bp,
    refundBaseAmount: quote.refund_base_amount,
    refundAmount: quote.refund_amount,
  };
  saveMockCancellation(record);
  return { data: toDto(record), meta: {} };
}
