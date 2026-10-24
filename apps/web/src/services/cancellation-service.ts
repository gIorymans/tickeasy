import { API_PATHS, IS_MOCK_API } from "@/config/api";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import {
  mockCreateCancellationLatencyMs,
  mockCreateOrderCancellation,
  mockGetCancellationQuote,
  mockGetOrderCancellation,
} from "@/mocks/cancellation.mock";
import { withMockLatency } from "@/mocks/mock-utils";
import type { CancellationQuoteDto, OrderCancellationDto } from "@/types/ticket";

/** Header carrying the idempotency key of a request that must not run twice. */
const IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";

function orderPath(orderId: string, suffix: string): string {
  return `${API_PATHS.orders}/${encodeURIComponent(orderId)}/${suffix}`;
}

/**
 * Whether the buyer may cancel the whole order now, the tier that applies and the amounts the
 * gateway computed (buyer-order-cancellation-flow.md 6). Only for display: the gateway computes the
 * quote again when the request is sent.
 * @throws ApiError `BOOKING_ORDER_NOT_FOUND` (404), `CLIENT_NETWORK_ERROR`, or any gateway failure
 */
export async function fetchCancellationQuote(orderId: string, signal?: AbortSignal): Promise<CancellationQuoteDto> {
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetCancellationQuote(orderId), signal)
    : await apiRequest<CancellationQuoteDto>(orderPath(orderId, "cancellation-quote"), { signal });
  return response.data;
}

/**
 * The buyer cancellation of the order with its refund, as Booking Service holds it now.
 * @returns null when the order has no cancellation (404 `BOOKING_CANCELLATION_NOT_FOUND`)
 * @throws ApiError `BOOKING_ORDER_NOT_FOUND` (404), `CLIENT_NETWORK_ERROR`, or any gateway failure
 */
export async function fetchOrderCancellation(orderId: string, signal?: AbortSignal): Promise<OrderCancellationDto | null> {
  try {
    const response = IS_MOCK_API
      ? await withMockLatency(() => mockGetOrderCancellation(orderId), signal)
      : await apiRequest<OrderCancellationDto>(orderPath(orderId, "cancellation"), { signal });
    return response.data;
  } catch (error) {
    if (isApiError(error) && error.code === API_ERROR_CODES.cancellationNotFound) return null;
    throw error;
  }
}

/**
 * Cancels every ticket of the order (buyer-order-cancellation-flow.md 3). The gateway answers 200
 * `COMPLETED` when the refund is settled at once, otherwise 202 while Payment keeps querying the
 * provider. Replaying the same key answers the cancellation created the first time.
 * @param idempotencyKey same value for every attempt of the same request
 * @throws ApiError `BOOKING_CANCELLATION_REJECTED` (422) with `details[0].blocked_reason`,
 *   `BOOKING_CANCELLATION_EXISTS` (409), `CLIENT_NETWORK_ERROR`, or any gateway failure
 */
export async function createOrderCancellation(orderId: string, idempotencyKey: string): Promise<OrderCancellationDto> {
  const response = IS_MOCK_API
    ? await withMockLatency(
        () => mockCreateOrderCancellation(orderId, idempotencyKey),
        undefined,
        mockCreateCancellationLatencyMs(),
      )
    : await apiRequest<OrderCancellationDto>(orderPath(orderId, "cancellations"), {
        method: "POST",
        headers: { "Content-Type": "application/json", [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
        body: JSON.stringify({}),
      });
  return response.data;
}
