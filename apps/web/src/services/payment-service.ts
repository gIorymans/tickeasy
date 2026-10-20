import { API_PATHS, IS_MOCK_API } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import { mockCreateOrder, mockCreateOrderLatencyMs, mockGetPaymentMethods } from "@/mocks/payment.mock";
import { withMockLatency } from "@/mocks/mock-utils";
import type {
  CreatedOrder,
  CreatedOrderDto,
  CreateOrderRequestDto,
  PaymentMethod,
  PaymentMethodDto,
} from "@/types/payment";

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
