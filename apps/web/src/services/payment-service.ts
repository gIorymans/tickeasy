import { API_PATHS, IS_MOCK_API, PAYMENT_CONFIRM_TIMEOUT_MS } from "@/config/api";
import type { AppLocale } from "@/i18n/routing";
import { apiRequest } from "@/lib/api/client";
import { toPaymentResult } from "@/lib/booking/payment-result";
import {
  mockCreateOrder,
  mockCreateOrderLatencyMs,
  mockGetOrder,
  mockGetPaymentMethods,
  mockPaymentConfirmTimeoutMs,
} from "@/mocks/payment.mock";
import { withMockLatency } from "@/mocks/mock-utils";
import type { ServerTimeMeta } from "@/types/booking";
import type {
  CreatedOrder,
  CreatedOrderDto,
  CreateOrderRequestDto,
  OrderDto,
  PaymentMethod,
  PaymentMethodDto,
  PaymentOrder,
} from "@/types/payment";
import { clockOffset } from "./booking-service";
import { toCheckoutLines, toCheckoutPricing } from "./checkout-service";

/** Header carrying the idempotency key of a request that must not run twice. */
const IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";

/**
 * Payment methods the buyer can pick: active ones only (`payment_methods.is_active`), in the
 * configured `display_order`. Assumed contract: `GET /api/v1/payment-methods`.
 * @throws ApiError any gateway failure
 */
export async function fetchPaymentMethods(signal?: AbortSignal): Promise<PaymentMethod[]> {
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetPaymentMethods(), signal)
    : await apiRequest<PaymentMethodDto[]>(API_PATHS.paymentMethods, { signal });
  return response.data
    .filter((method) => method.is_active)
    .sort((a, b) => a.display_order - b.display_order)
    .map((method) => ({
      code: method.code,
      provider: method.provider,
      displayName: method.display_name,
      iconUrl: method.icon_url,
    }));
}

/**
 * Turns the hold into an order waiting for payment and opens its payment transaction. Assumed
 * contract: `POST /api/v1/orders` with an `Idempotency-Key` header; replaying the same key and body
 * answers the order created the first time instead of opening a second transaction.
 * @param request what the buyer confirmed on step 3
 * @param idempotencyKey same value for every attempt of the same request
 * @returns the order and the provider page to open
 * @throws ApiError `BOOKING_RESERVATION_NOT_FOUND` (404) once the hold ended,
 *   `BOOKING_PRICE_CHANGED` (409) with the new totals, a `BOOKING_VOUCHER_*` refusal,
 *   `BOOKING_EVENT_CANCELLED` (409), or any gateway failure
 */
export async function createOrder(request: CreateOrderRequestDto, idempotencyKey: string): Promise<CreatedOrder> {
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockCreateOrder(request, idempotencyKey), undefined, mockCreateOrderLatencyMs())
    : await apiRequest<CreatedOrderDto>(API_PATHS.orders, {
        method: "POST",
        headers: { "Content-Type": "application/json", [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
        body: JSON.stringify(request),
      });
  return {
    orderId: response.data.order.id,
    transactionId: response.data.payment.transaction_id,
    payUrl: response.data.payment.pay_url,
  };
}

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
  };
}

/**
 * The order as the gateway knows it now, for the payment result page. Assumed contract:
 * `GET /api/v1/orders/{id}`, answering only the buyer's own orders.
 * @throws ApiError `BOOKING_ORDER_NOT_FOUND` (404), or any gateway failure
 */
export async function fetchPaymentOrder(params: {
  orderId: string;
  locale: AppLocale;
  signal?: AbortSignal;
}): Promise<PaymentOrder> {
  const { orderId, locale, signal } = params;
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetOrder(orderId), signal)
    : await apiRequest<OrderDto, ServerTimeMeta>(`${API_PATHS.orders}/${encodeURIComponent(orderId)}`, { signal });
  return toPaymentOrder(response.data, response.meta, locale);
}

/**
 * How long the result page waits for MoMo's answer before saying the order is still being
 * processed. Mock mode can shorten it so the state is quick to check.
 */
export function paymentConfirmTimeoutMs(orderId: string): number {
  return (IS_MOCK_API ? mockPaymentConfirmTimeoutMs(orderId) : null) ?? PAYMENT_CONFIRM_TIMEOUT_MS;
}
