import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import type { ServerTimeMeta } from "@/types/booking";
import type {
  CreatedOrderDto,
  CreateOrderRequestDto,
  OrderDto,
  OrderStatus,
  PaymentMethodDto,
  PaymentTransactionStatus,
  PriceChangedDetailDto,
} from "@/types/payment";
import {
  fail,
  findMockUpcomingSessionId,
  liveReservations,
  playOnce,
  readScenario,
  readState,
  requireSession,
  serverMeta,
  writeState,
  type MockBookingState,
  type StoredOrder,
  type StoredReservation,
} from "./booking.mock";
import { findMockSessionDetail } from "./event-detail.mock";
import { firstTicketClassId, priceReservation, priceReservationItems, requireReservation } from "./checkout.mock";
import { assertMockSession, mockGetCurrentAccount } from "./session.mock";

// Mock of booking step 3: the payment methods of payment-service and the "create order" call,
// idempotent by the `Idempotency-Key` header the way the gateway is assumed to be. Created orders
// live in the booking mock storage, so /dev/mock resets them together with the holds. `pay_url`
// opens /dev/mock/momo, a stand-in for the MoMo payment page.

/** VNPAY is configured but switched off, so the list shows only active methods. */
const MOCK_PAYMENT_METHODS: PaymentMethodDto[] = [
  {
    code: "VNPAY_QR",
    provider: "VNPAY",
    displayName: "VNPAY",
    iconUrl: null,
    displayOrder: 2,
    isActive: false,
  },
  {
    code: "MOMO_WALLET",
    provider: "MOMO",
    displayName: "MoMo",
    iconUrl: "/mocks/payment-methods/momo.svg",
    displayOrder: 1,
    isActive: true,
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
      ? MOCK_PAYMENT_METHODS.map((method) => ({ ...method, isActive: false }))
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
    const detail: PriceChangedDetailDto = { payableAmount: pricing.payable_amount };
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
  state.orders[idempotencyKey] = {
    reservationId: reservation.id,
    fingerprint,
    response,
    snapshot: {
      reservation: { ...reservation },
      items: priceReservationItems(state, reservation),
      pricing,
      contactEmail: state.recipients[reservation.id]?.email ?? null,
    },
  };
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

// Mock of the payment result (TASK 10). The stand-in MoMo page records what "MoMo" decided for a
// transaction; `GET /api/v1/orders/{id}` turns it into the order status only after a delay, the way
// the gateway waits for MoMo's notification, so the page shows "Đang xác nhận" first.

export type MockMomoOutcome =
  | "success"
  | "slow-success"
  | "failed-kept"
  | "failed-released"
  | "cancelled-kept"
  | "cancelled-released"
  | "late-refund"
  | "no-result"
  | "no-result-short";

export interface MockMomoOutcomeOption {
  outcome: MockMomoOutcome;
  label: string;
  /** `resultCode` MoMo puts in the redirect; the result page ignores it. */
  resultCode: number;
}

export const MOCK_MOMO_OUTCOMES: MockMomoOutcomeOption[] = [
  { outcome: "success", label: "Thanh toán thành công (máy chủ xác nhận sau khoảng 4 giây)", resultCode: 0 },
  { outcome: "slow-success", label: "Thanh toán thành công, MoMo báo kết quả chậm (khoảng 25 giây)", resultCode: 0 },
  { outcome: "failed-kept", label: "Thanh toán thất bại, máy chủ vẫn giữ chỗ (thử Thanh toán lại)", resultCode: 1001 },
  { outcome: "failed-released", label: "Thanh toán thất bại, máy chủ đã nhả ghế (thử Chọn lại vé)", resultCode: 1001 },
  { outcome: "cancelled-kept", label: "Hủy giao dịch trên MoMo, máy chủ vẫn giữ chỗ", resultCode: 1006 },
  { outcome: "cancelled-released", label: "Hủy giao dịch trên MoMo, máy chủ đã nhả ghế", resultCode: 1006 },
  {
    outcome: "late-refund",
    label: "Thanh toán về trễ: giữ chỗ đã hết và vé đã bán cho người khác, đơn được hoàn 100%",
    resultCode: 0,
  },
  {
    outcome: "no-result",
    label: "MoMo không gửi kết quả (redirect báo thành công nhưng máy chủ không nhận được thông báo; chờ 3 phút)",
    resultCode: 0,
  },
  {
    outcome: "no-result-short",
    label: "MoMo không gửi kết quả, rút thời gian chờ của trang còn 20 giây",
    resultCode: 0,
  },
];

/** Time the gateway takes to receive MoMo's notification and settle the order. */
const CONFIRM_DELAY_MS = 4_000;
const SLOW_CONFIRM_DELAY_MS = 25_000;
/** `no-result-short`: the result page stops waiting after this long instead of 3 minutes. */
const SHORT_CONFIRM_TIMEOUT_MS = 20_000;
/** Event used by the /dev/mock shortcuts that open a result without going through steps 1 to 3. */
const MOCK_RESULT_EVENT_SLUG = "concert-rock-mua-thu";
const MOCK_RESULT_TICKET_COUNT = 2;

type FinalOutcome = Exclude<MockMomoOutcome, "no-result" | "no-result-short">;

const OUTCOME_STATUS: Record<FinalOutcome, { order: OrderStatus; payment: PaymentTransactionStatus }> = {
  success: { order: "PAID", payment: "SUCCESS" },
  "slow-success": { order: "PAID", payment: "SUCCESS" },
  "failed-kept": { order: "CANCELLED", payment: "FAILED" },
  "failed-released": { order: "CANCELLED", payment: "FAILED" },
  "cancelled-kept": { order: "CANCELLED", payment: "CANCELLED" },
  "cancelled-released": { order: "CANCELLED", payment: "CANCELLED" },
  "late-refund": { order: "CANCELLED", payment: "SUCCESS" },
};

function isFinalOutcome(outcome: MockMomoOutcome): outcome is FinalOutcome {
  return outcome !== "no-result" && outcome !== "no-result-short";
}

function findOrder(state: MockBookingState, orderId: string): StoredOrder | null {
  return Object.values(state.orders).find((item) => item.response.order.id === orderId) ?? null;
}

/**
 * Records what the buyer chose on the stand-in MoMo page.
 * @returns the order id, to open its result page; null for an unknown transaction
 */
export function recordMockMomoOutcome(transactionId: string, outcome: MockMomoOutcome): string | null {
  const state = readState();
  const order = Object.values(state.orders).find((item) => item.response.payment.transaction_id === transactionId);
  if (!order) return null;
  state.paymentOutcomes[transactionId] = { outcome, decidedAt: Date.now(), isSettled: false };
  writeState(state);
  return order.response.order.id;
}

/**
 * How long the result page waits for this order before saying it is still being processed; null
 * keeps the real 3 minutes.
 */
export function mockPaymentConfirmTimeoutMs(orderId: string): number | null {
  const state = readState();
  const order = findOrder(state, orderId);
  const outcome = order && state.paymentOutcomes[order.response.payment.transaction_id];
  return outcome?.outcome === "no-result-short" ? SHORT_CONFIRM_TIMEOUT_MS : null;
}

/** Inventory changes of a final result, applied once. */
function settle(state: MockBookingState, reservation: StoredReservation, outcome: FinalOutcome): void {
  const removeHold = () => {
    state.reservations = state.reservations.filter((item) => item.id !== reservation.id);
  };
  switch (outcome) {
    case "success":
    case "slow-success":
      removeHold();
      state.takenSeatIds.push(...reservation.seatIds);
      state.purchasedCount +=
        reservation.seatIds.length + reservation.gaItems.reduce((sum, item) => sum + item.quantity, 0);
      return;
    case "late-refund":
      // The hold ended before MoMo answered and another buyer took the tickets meanwhile.
      removeHold();
      state.takenSeatIds.push(...reservation.seatIds);
      return;
    case "failed-released":
    case "cancelled-released":
      removeHold();
      return;
    default:
      // `*-kept`: the gateway keeps the hold until it expires.
      return;
  }
}

/**
 * Mock of `GET /api/v1/orders/{id}`.
 * @throws ApiError `BOOKING_ORDER_NOT_FOUND` (404) for an unknown order
 */
export function mockGetOrder(orderId: string): ApiResponse<OrderDto, ServerTimeMeta> {
  assertMockSession();
  const state = readState();
  const order = findOrder(state, orderId);
  const snapshot = order?.snapshot;
  const detail = snapshot ? findMockSessionDetail(snapshot.reservation.sessionId) : null;
  if (!order || !snapshot || !detail) fail(API_ERROR_CODES.orderNotFound, `Order ${orderId} not found`, 404);

  const transactionId = order.response.payment.transaction_id;
  const decided = state.paymentOutcomes[transactionId];
  const delay = decided?.outcome === "slow-success" ? SLOW_CONFIRM_DELAY_MS : CONFIRM_DELAY_MS;
  const outcome =
    decided && isFinalOutcome(decided.outcome) && Date.now() >= decided.decidedAt + delay ? decided.outcome : null;
  if (decided && outcome && !decided.isSettled) {
    settle(state, snapshot.reservation, outcome);
    decided.isSettled = true;
    writeState(state);
  }

  const status = outcome
    ? OUTCOME_STATUS[outcome]
    : { order: "PENDING_PAYMENT" as const, payment: "PENDING" as const };
  const keptHold =
    outcome === "failed-kept" || outcome === "cancelled-kept"
      ? liveReservations(state).find((item) => item.id === snapshot.reservation.id)
      : undefined;
  const { event, session } = detail;
  const paidAt = decided && status.order === "PAID" ? new Date(decided.decidedAt + delay).toISOString() : null;

  return {
    data: {
      id: order.response.order.id,
      status: status.order,
      event: {
        id: event.id,
        slug: event.slug,
        name: event.name,
        venue_name: event.venue.name,
        venue_address: event.venue.address,
      },
      session: { id: session.id, starts_at: session.starts_at, ends_at: session.ends_at },
      items: snapshot.items,
      pricing: snapshot.pricing,
      contact_email: snapshot.contactEmail,
      paid_at: paidAt,
      payment: { transaction_id: transactionId, provider: "MOMO", status: status.payment },
      reservation: keptHold ? { id: keptHold.id, expires_at: new Date(keptHold.expiresAt).toISOString() } : null,
      refund:
        outcome === "late-refund" ? { status: "PENDING", refund_amount: snapshot.pricing.payable_amount } : null,
    },
    meta: serverMeta(),
  };
}

/**
 * /dev/mock shortcut: creates a hold of two GA tickets and its order for the nearest session of the
 * rock concert, as steps 1 to 3 would, and records the MoMo outcome right away.
 * @returns the order id, or null when the mock event has no upcoming session
 */
export function seedMockPaymentResult(outcome: MockMomoOutcome): string | null {
  const sessionId = findMockUpcomingSessionId(MOCK_RESULT_EVENT_SLUG);
  if (!sessionId) return null;
  const { event } = requireSession(sessionId);
  const ticketClass = event.ticket_classes.find((item) => item.seat_type === "GA");
  if (!ticketClass) return null;

  const state = readState();
  const now = Date.now();
  const reservation: StoredReservation = {
    id: crypto.randomUUID(),
    sessionId,
    eventId: event.id,
    expiresAt: now + PAYMENT_WINDOW_MS,
    seatIds: [],
    gaItems: [{ ticketClassId: ticketClass.id, quantity: MOCK_RESULT_TICKET_COUNT }],
  };
  state.reservations = [...liveReservations(state).filter((item) => item.eventId !== event.id), reservation];
  const account = mockGetCurrentAccount().data;
  state.recipients[reservation.id] = {
    full_name: account.full_name,
    email: account.email,
    phone: account.phone ?? "",
    id_card_number: null,
  };

  const pricing = priceReservation(state, reservation);
  const transactionId = crypto.randomUUID();
  const expiresAt = new Date(reservation.expiresAt).toISOString();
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
      method_code: "MOMO_WALLET",
      provider: "MOMO",
      status: "PENDING",
      pay_url: payUrl,
      expires_at: expiresAt,
    },
  };
  state.orders[crypto.randomUUID()] = {
    reservationId: reservation.id,
    fingerprint: "dev-mock-shortcut",
    response,
    snapshot: {
      reservation: { ...reservation },
      items: priceReservationItems(state, reservation),
      pricing,
      contactEmail: account.email,
    },
  };
  state.paymentOutcomes[transactionId] = { outcome, decidedAt: now, isSettled: false };
  writeState(state);
  return response.order.id;
}
