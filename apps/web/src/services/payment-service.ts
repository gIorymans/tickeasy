import { API_PATHS, isMockApiDomain, PAYMENT_CONFIRM_TIMEOUT_MS } from "@/config/api";
import type { AppLocale } from "@/i18n/routing";
import { API_ERROR_CODES, ApiError, isApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import type { SpringPageDto } from "@/lib/api/types";
import { toPaymentResult, toPaymentResultFromApiOrder } from "@/lib/booking/payment-result";
import {
  mockCreateOrder,
  mockCreateOrderLatencyMs,
  mockGetOrder,
  mockGetPaymentMethods,
  mockPaymentConfirmTimeoutMs,
} from "@/mocks/payment.mock";
import { withMockLatency } from "@/mocks/mock-utils";
import type { ServerTimeMeta } from "@/types/booking";
import type { CheckoutLine, CheckoutPricing } from "@/types/checkout";
import type { ApiOrder, ApiOrderItem, ApiOrderSummary } from "@/types/order-api";
import type {
  ApiPaymentSession,
  CreatedOrder,
  CreateOrderRequestDto,
  OrderDto,
  PaymentMethod,
  PaymentMethodDto,
  PaymentOrder,
  PaymentProvider,
} from "@/types/payment";
import { clockOffset } from "./booking-service";
import { toLocalizedText } from "./catalog-service";
import { toCheckoutLines, toCheckoutPricing } from "./checkout-service";

/**
 * Step 3 and the payment result call the real gateway unless the app runs in mock mode and the
 * "payment" domain is not listed in `NEXT_PUBLIC_API_REAL_DOMAINS`. The payment methods list is part
 * of it (`GET /payment-methods`, Payment).
 */
export const IS_PAYMENT_MOCKED = isMockApiDomain("payment");

/**
 * Fingerprint of the real "create order" key: its body is the hold and the total the buyer saw, so
 * a new total (after `BOOKING_PRICE_CHANGED`) is a new request with a new key; the method is not
 * part of it.
 */
export function realOrderFingerprint(payableAmount: number): string {
  return `order:${payableAmount}`;
}

/** Header carrying the idempotency key of a request that must not run twice. */
const IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";
const JSON_HEADERS = { "Content-Type": "application/json" };

/**
 * Payment methods the buyer can pick: active ones only (`payment_methods.is_active`), in the
 * configured `displayOrder`: `GET /api/v1/payment-methods` (payment 01).
 * @throws ApiError any gateway failure
 */
export async function fetchPaymentMethods(signal?: AbortSignal): Promise<PaymentMethod[]> {
  const response = IS_PAYMENT_MOCKED
    ? await withMockLatency(() => mockGetPaymentMethods(), signal)
    : await apiRequest<PaymentMethodDto[]>(API_PATHS.paymentMethods, { signal });
  return response.data
    .filter((method) => method.isActive)
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((method) => ({
      code: method.code,
      provider: method.provider,
      displayName: methodDisplayName(method.provider, method.displayName),
      iconUrl: method.iconUrl,
    }));
}

/** A hold that ended in any way is reported as `BOOKING_RESERVATION_NOT_FOUND`, as checkout does. */
function toHoldEndedError(error: unknown): unknown {
  if (
    isApiError(error) &&
    (error.code === API_ERROR_CODES.reservationExpired || error.code === API_ERROR_CODES.reservationReleased)
  ) {
    return new ApiError(API_ERROR_CODES.reservationNotFound, error.message, 404, error.details);
  }
  return error;
}

function orderPath(orderId: string, child = ""): string {
  return `${API_PATHS.orders}/${encodeURIComponent(orderId)}${child}`;
}

/**
 * The order still waiting for payment that this buyer made for the session: how a buyer whose key
 * was lost (another tab, cleared storage) finds the order their hold already became.
 */
async function findPendingOrder(sessionId: string): Promise<ApiOrder | null> {
  const params = new URLSearchParams({ status: "PENDING_PAYMENT", size: "20" });
  const page = await apiRequest<SpringPageDto<ApiOrderSummary>>(`${API_PATHS.orders}?${params}`);
  const found = page.data.content.find((order) => order.sessionId === sessionId);
  return found ? (await apiRequest<ApiOrder>(orderPath(found.orderId))).data : null;
}

/**
 * `POST /api/v1/orders` (booking 10): the hold becomes an order; a replayed key answers the same
 * order. The gateway refuses with `BOOKING_PRICE_CHANGED` (409, no order created) when the total
 * it prices now is not `expectedPayableAmount`.
 */
async function openOrder(
  reservationId: string,
  expectedPayableAmount: number,
  sessionId: string,
  idempotencyKey: string,
): Promise<ApiOrder> {
  try {
    const response = await apiRequest<ApiOrder>(API_PATHS.orders, {
      method: "POST",
      headers: { ...JSON_HEADERS, [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
      body: JSON.stringify({ reservationId, expectedPayableAmount }),
    });
    return response.data;
  } catch (error) {
    if (isApiError(error) && error.code === API_ERROR_CODES.reservationAlreadyOrdered) {
      const existing = await findPendingOrder(sessionId);
      if (existing) return existing;
    }
    throw toHoldEndedError(error);
  }
}

function toOrderPricing(order: ApiOrder): CheckoutPricing {
  // The order sends one discount total (group discount plus voucher): with a voucher it is shown on
  // the voucher line, without one it can only be the group discount.
  return {
    subtotal: order.subtotalAmount,
    groupDiscount: order.voucherCode ? 0 : order.discountAmount,
    voucher: order.voucherCode ? { code: order.voucherCode, discount: order.discountAmount } : null,
    discount: order.discountAmount,
    payable: order.payableAmount,
  };
}

/** One row per numbered seat and one per sale price of a general admission class, as checkout does. */
function toOrderLines(items: ApiOrderItem[]): CheckoutLine[] {
  const rows = new Map<string, CheckoutLine>();
  items.forEach((item, index) => {
    const key = item.seatId ?? `${item.ticketTypeId}:${item.salePrice}`;
    const row = rows.get(key);
    if (row) {
      row.quantity += 1;
      row.amount += item.salePrice;
      return;
    }
    rows.set(key, {
      key: item.seatId ? key : `${key}:${index}`,
      ticketClassId: item.ticketTypeId,
      className: item.ticketTypeName,
      seatLabel: item.seatLabel,
      quantity: 1,
      unitPrice: item.salePrice,
      amount: item.salePrice,
    });
  });
  return [...rows.values()];
}

/**
 * Turns the hold into an order waiting for payment and opens its payment session. The gateway does
 * it in two Booking calls, `POST /api/v1/orders` then `POST /api/v1/orders/{id}/payment-sessions`,
 * each with an `Idempotency-Key` derived from the one given (the second adds the method), so a
 * double click, a retry or a reload never makes a second order or transaction. Mock mode makes both
 * in one call.
 * @param request what the buyer confirmed on step 3
 * @param idempotencyKey same value for every attempt of the same request
 * @param context session of the hold, to recover an order whose key was lost
 * @returns the order and the provider page to open
 * @throws ApiError `BOOKING_RESERVATION_NOT_FOUND` (404) once the hold ended,
 *   `BOOKING_PRICE_CHANGED` (409, `details[0].payableAmount`; no order was created),
 *   a `BOOKING_VOUCHER_*` refusal, `BOOKING_EVENT_CANCELLED`, `BOOKING_ORDER_CANCELLED` or
 *   `BOOKING_ORDER_PAYMENT_EXPIRED` (409), or any gateway failure
 */
export async function createOrder(
  request: CreateOrderRequestDto,
  idempotencyKey: string,
  context: { sessionId: string },
): Promise<CreatedOrder> {
  if (IS_PAYMENT_MOCKED) {
    const response = await withMockLatency(
      () => mockCreateOrder(request, idempotencyKey),
      undefined,
      mockCreateOrderLatencyMs(),
    );
    return {
      orderId: response.data.order.id,
      transactionId: response.data.payment.transaction_id,
      payUrl: response.data.payment.pay_url,
      provider: response.data.payment.provider,
    };
  }

  const order = await openOrder(
    request.reservation_id,
    request.expected_payable_amount,
    context.sessionId,
    idempotencyKey,
  );
  try {
    const session = await apiRequest<ApiPaymentSession>(orderPath(order.orderId, "/payment-sessions"), {
      method: "POST",
      headers: { ...JSON_HEADERS, [IDEMPOTENCY_KEY_HEADER]: `${idempotencyKey}:${request.payment_method_code}` },
      body: JSON.stringify({ methodCode: request.payment_method_code }),
    });
    return {
      orderId: order.orderId,
      transactionId: session.data.paymentTransactionId,
      payUrl: session.data.payUrl,
      provider: session.data.provider,
    };
  } catch (error) {
    if (isApiError(error) && error.code === API_ERROR_CODES.orderAlreadyPaid) {
      return { orderId: order.orderId, transactionId: null, payUrl: null, provider: null };
    }
    throw error;
  }
}

/** Mock orders carry the provider only; names as payment-service `payment_methods.display_name`. */
const MOCK_PROVIDER_NAMES: Record<PaymentProvider, string> = {
  MOMO: "Ví MoMo",
  VNPAY: "VNPay",
  ZALOPAY: "ZaloPay",
  FAKE_PROVIDER: "E-Wallet",
};

/** The development wallet is stored as "Fake wallet (dev)"; buyers see it as a plain e-wallet. */
const methodDisplayName = (provider: PaymentProvider, stored: string) => (provider === "FAKE_PROVIDER" ? MOCK_PROVIDER_NAMES.FAKE_PROVIDER : stored);

function toPaymentOrder(dto: OrderDto, meta: ServerTimeMeta, locale: AppLocale): PaymentOrder {
  return {
    id: dto.id,
    event: {
      id: dto.event.id,
      slug: dto.event.slug,
      name: dto.event.name[locale],
      venueName: dto.event.venue_name[locale],
      venueAddress: dto.event.venue_address[locale],
    },
    sessionId: dto.session.id,
    sessionStartsAt: dto.session.starts_at,
    sessionEndsAt: dto.session.ends_at,
    lines: toCheckoutLines(dto.items, locale),
    pricing: toCheckoutPricing(dto.pricing),
    contactEmail: dto.contact_email,
    result: toPaymentResult(dto, clockOffset(meta)),
    paymentMethodName: dto.payment ? MOCK_PROVIDER_NAMES[dto.payment.provider] : null,
    continuePayment: null,
    clockOffsetMs: clockOffset(meta),
  };
}

/**
 * The order as the gateway knows it now, for the payment result page: `GET /api/v1/orders/{id}`
 * (booking 12), answering only the buyer's own orders.
 * @throws ApiError `BOOKING_ORDER_NOT_FOUND` (404), or any gateway failure
 */
export async function fetchPaymentOrder(params: {
  orderId: string;
  locale: AppLocale;
  signal?: AbortSignal;
}): Promise<PaymentOrder> {
  const { orderId, locale, signal } = params;
  if (IS_PAYMENT_MOCKED) {
    const response = await withMockLatency(() => mockGetOrder(orderId), signal);
    return toPaymentOrder(response.data, response.meta, locale);
  }
  const { data } = await apiRequest<ApiOrder>(orderPath(orderId), { signal });
  return {
    id: data.orderId,
    // The order read carries no slug.
    event: {
      id: data.eventId,
      slug: "",
      name: toLocalizedText(data.eventName, locale),
      venueName: toLocalizedText(data.venueName, locale),
      venueAddress: toLocalizedText(data.venueAddress, locale),
    },
    sessionId: data.sessionId,
    sessionStartsAt: data.sessionStartAt,
    sessionEndsAt: data.sessionEndAt ?? data.sessionStartAt,
    lines: toOrderLines(data.items),
    pricing: toOrderPricing(data),
    contactEmail: data.recipient.email,
    result: toPaymentResultFromApiOrder(data),
    paymentMethodName: data.payment?.methodName ?? null,
    continuePayment:
      data.status === "PENDING_PAYMENT" && data.payment?.status === "PENDING" && data.payment.payUrl
        ? { payUrl: data.payment.payUrl, expiresAt: data.payment.expiresAt ?? data.expiresAt }
        : null,
    clockOffsetMs: clockOffset({ server_time: data.serverTime }),
  };
}

/**
 * How long the result page waits for the provider's answer before saying the order is still being
 * processed. Mock mode can shorten it so the state is quick to check.
 */
export function paymentConfirmTimeoutMs(orderId: string): number {
  return (IS_PAYMENT_MOCKED ? mockPaymentConfirmTimeoutMs(orderId) : null) ?? PAYMENT_CONFIRM_TIMEOUT_MS;
}
