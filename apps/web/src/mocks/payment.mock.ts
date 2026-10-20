import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import type { CreatedOrderDto, CreateOrderRequestDto, PaymentMethodDto, PriceChangedDetailDto } from "@/types/payment";
import { fail, liveReservations, playOnce, readScenario, readState, writeState } from "./booking.mock";
import { firstTicketClassId, priceReservation, requireReservation } from "./checkout.mock";
import { assertMockSession } from "./session.mock";

// Mock of booking step 3: the payment methods of payment-service and the "create order" call,
// idempotent by the `Idempotency-Key` header the way the gateway is assumed to be. Created orders
// live in the booking mock storage, so /dev/mock resets them together with the holds. `pay_url`
// opens /dev/mock/momo, a stand-in for the MoMo payment page.

/** VNPAY is configured but switched off, so the list shows only active methods. */
const MOCK_PAYMENT_METHODS: PaymentMethodDto[] = [
  {
    code: "VNPAY_QR",
    provider: "VNPAY",
    display_name: "VNPAY",
    icon_url: null,
    display_order: 2,
    is_active: false,
  },
  {
    code: "MOMO_WALLET",
    provider: "MOMO",
    display_name: "MoMo",
    icon_url: "/mocks/payment-methods/momo.svg",
    display_order: 1,
    is_active: true,
  },
];

/** Path of the stand-in MoMo page (dev only). */
export const MOCK_MOMO_PAGE_PATH = "/dev/mock/momo";
export const MOCK_MOMO_TRANSACTION_PARAM = "transaction_id";

/** Time the gateway takes to open a transaction; long enough to see "Đang tạo thanh toán...". */
const PAYMENT_LATENCY_MS = 900;
/** `payment-slow`: the gateway takes this long instead. */
const SLOW_PAYMENT_LATENCY_MS = 4_000;
/** Payment window of a created order (`payment_transactions.expires_at`). */
const PAYMENT_WINDOW_MS = 10 * 60_000;
const PRICE_CHANGE_VND = 50_000;

/**
 * Mock of `GET /api/v1/payment-methods`: every configured method, active or not.
 * @throws ApiError 503 in the `payment-methods-error` scenario
 */
export function mockGetPaymentMethods(): ApiResponse<PaymentMethodDto[]> {
  assertMockSession();
  const scenario = readScenario();
  if (scenario === "payment-methods-error") fail("PAYMENT_UNAVAILABLE", "Mock payment methods failure", 503);
  const methods =
    scenario === "payment-methods-empty"
      ? MOCK_PAYMENT_METHODS.map((method) => ({ ...method, is_active: false }))
      : MOCK_PAYMENT_METHODS;
  return { data: methods, meta: {} };
}

/** Simulated latency of `POST /api/v1/orders` for the current scenario. */
export function mockCreateOrderLatencyMs(): number {
  return readScenario() === "payment-slow" ? SLOW_PAYMENT_LATENCY_MS : PAYMENT_LATENCY_MS;
}

/** Same comparison the gateway is assumed to make between a replayed key and the first request. */
function requestFingerprint(request: CreateOrderRequestDto): string {
  return JSON.stringify([
    request.reservation_id,
    request.payment_method_code,
    request.expected_payable_amount,
    request.voucher_code,
  ]);
}

/**
 * Mock of `POST /api/v1/orders`. A replayed `Idempotency-Key` with the same body answers the order
 * created the first time, even when that answer was lost on the way; the same key with another
 * body is refused.
 * @throws ApiError `BOOKING_RESERVATION_NOT_FOUND` (404), `BOOKING_PRICE_CHANGED` (409) with the
 *   new totals, a `BOOKING_VOUCHER_*` refusal, `BOOKING_EVENT_CANCELLED` (409),
 *   `BOOKING_IDEMPOTENCY_KEY_REUSED` (422), `CLIENT_NETWORK_ERROR` or 500 in the error scenarios
 */
export function mockCreateOrder(request: CreateOrderRequestDto, idempotencyKey: string): ApiResponse<CreatedOrderDto> {
  assertMockSession();
  const state = readState();
  const scenario = readScenario();
  const fingerprint = requestFingerprint(request);

  const replay = state.orders[idempotencyKey];
  if (replay) {
    if (replay.fingerprint !== fingerprint) {
      fail("BOOKING_IDEMPOTENCY_KEY_REUSED", "Idempotency key reused with another body", 422);
    }
    return { data: replay.response, meta: {} };
  }

  if (scenario === "payment-hold-expired") {
    state.reservations = liveReservations(state).filter((item) => item.id !== request.reservation_id);
    writeState(state);
  }
  const reservation = requireReservation(state, request.reservation_id);

  if (scenario === "payment-event-cancelled") {
    state.cancelledEventIds.push(reservation.eventId);
    state.reservations = liveReservations(state).filter((item) => item.eventId !== reservation.eventId);
    writeState(state);
    fail(API_ERROR_CODES.eventCancelled, "Event cancelled", 409);
  }
  if (scenario === "payment-error" && playOnce(state, scenario)) {
    writeState(state);
    fail("BOOKING_INTERNAL_ERROR", "Mock order failure", 500);
  }
  if (scenario === "payment-price-changed" && playOnce(state, scenario)) {
    const classId = firstTicketClassId(reservation);
    if (classId) state.priceAdjustments[classId] = (state.priceAdjustments[classId] ?? 0) + PRICE_CHANGE_VND;
    writeState(state);
  }
  const voucherCode = state.vouchers[reservation.id] ?? null;
  if (scenario === "payment-voucher-invalid" && voucherCode && playOnce(state, scenario)) {
    state.exhaustedVoucherCodes.push(voucherCode);
    writeState(state);
  }

  // The voucher is checked before the total, so a voucher that just ran out is named as the cause.
  if (request.voucher_code) {
    const priced = priceReservation(state, reservation);
    if (priced.voucher?.code !== request.voucher_code) {
      fail(API_ERROR_CODES.voucherUsageExhausted, "Voucher no longer applies", 409);
    }
  }
  const pricing = priceReservation(state, reservation);
  if (pricing.payable_amount !== request.expected_payable_amount) {
    const detail: PriceChangedDetailDto = pricing;
    fail(API_ERROR_CODES.priceChanged, "Payable amount changed", 409, detail);
  }

  const transactionId = crypto.randomUUID();
  const expiresAt = new Date(Math.min(reservation.expiresAt, Date.now() + PAYMENT_WINDOW_MS)).toISOString();
  const payUrl = `${window.location.origin}${MOCK_MOMO_PAGE_PATH}?${new URLSearchParams({
    [MOCK_MOMO_TRANSACTION_PARAM]: transactionId,
  })}`;
  const response: CreatedOrderDto = {
    order: {
      id: crypto.randomUUID(),
      status: "PENDING_PAYMENT",
      payable_amount: pricing.payable_amount,
      expires_at: expiresAt,
    },
    payment: {
      transaction_id: transactionId,
      method_code: request.payment_method_code,
      provider: "MOMO",
      status: "PENDING",
      pay_url: payUrl,
      expires_at: expiresAt,
    },
  };
  state.orders[idempotencyKey] = { reservationId: reservation.id, fingerprint, response };
  writeState(state);

  if (scenario === "payment-lost-response" && playOnce(state, scenario)) {
    writeState(state);
    throw new ApiError(API_ERROR_CODES.network, "Mock response lost after the order was created", 0);
  }
  return { data: response, meta: {} };
}

/** What the stand-in MoMo page shows about one transaction. */
export interface MockMomoTransaction {
  orderId: string;
  amount: number;
  expiresAt: string;
  reservationId: string;
  /** Transactions created for the same hold: stays 1 when retries reuse the idempotency key. */
  transactionsForHold: number;
}

export function findMockMomoTransaction(transactionId: string): MockMomoTransaction | null {
  const orders = Object.values(readState().orders);
  const entry = orders.find((item) => item.response.payment.transaction_id === transactionId);
  if (!entry) return null;
  return {
    orderId: entry.response.order.id,
    amount: entry.response.order.payable_amount,
    expiresAt: entry.response.payment.expires_at,
    reservationId: entry.reservationId,
    transactionsForHold: orders.filter((item) => item.reservationId === entry.reservationId).length,
  };
}
