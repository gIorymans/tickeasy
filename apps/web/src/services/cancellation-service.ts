import { API_PATHS, isMockApiDomain } from "@/config/api";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import { readContract } from "@/lib/api/contract";
import {
  toCancellationQuoteDtoFromApi,
  toOrderCancellationDtoFromApi,
} from "@/lib/tickets/cancellation-map";
import {
  mockCreateCancellationLatencyMs,
  mockCreateOrderCancellation,
  mockGetCancellationQuote,
  mockGetOrderCancellation,
} from "@/mocks/cancellation.mock";
import { withMockLatency } from "@/mocks/mock-utils";
import type { CancellationQuoteDto, OrderCancellationDto } from "@/types/ticket";
import {
  cancellationQuoteApiSchema,
  orderCancellationApiSchema,
} from "@/types/cancellation-api";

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
  if (isMockApiDomain("cancellations")) {
    const response = await withMockLatency(() => mockGetCancellationQuote(orderId), signal);
    return response.data;
  }
  const response = await apiRequest<unknown>(orderPath(orderId, "cancellation-quote"), { signal });
  return toCancellationQuoteDtoFromApi(
    readContract(cancellationQuoteApiSchema, response.data, "cancellation-quote"),
  );
}

/**
 * The buyer cancellation of the order with its refund, as Booking Service holds it now.
 * @returns null when the order has no cancellation (404 `BOOKING_CANCELLATION_NOT_FOUND`)
 * @throws ApiError `BOOKING_ORDER_NOT_FOUND` (404), `CLIENT_NETWORK_ERROR`, or any gateway failure
 */
export async function fetchOrderCancellation(orderId: string, signal?: AbortSignal): Promise<OrderCancellationDto | null> {
  try {
    if (isMockApiDomain("cancellations")) {
      const response = await withMockLatency(() => mockGetOrderCancellation(orderId), signal);
      return response.data;
    }
    const response = await apiRequest<unknown>(orderPath(orderId, "cancellation"), { signal });
    return toOrderCancellationDtoFromApi(
      readContract(orderCancellationApiSchema, response.data, "cancellation"),
    );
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
  if (isMockApiDomain("cancellations")) {
    const response = await withMockLatency(
      () => mockCreateOrderCancellation(orderId, idempotencyKey),
      undefined,
      mockCreateCancellationLatencyMs(),
    );
    return response.data;
  }
  const response = await apiRequest<unknown>(orderPath(orderId, "cancellations"), {
    method: "POST",
    headers: { "Content-Type": "application/json", [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
    body: JSON.stringify({}),
  });
  return toOrderCancellationDtoFromApi(
    readContract(orderCancellationApiSchema, response.data, "cancellations"),
  );
}
