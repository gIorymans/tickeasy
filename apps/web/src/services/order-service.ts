import { API_PATHS, isMockApiDomain } from "@/config/api";
import { ORDERS_PAGE_SIZE } from "@/config/orders";
import { apiRequest } from "@/lib/api/client";
import type { ApiResponse, PaginationMeta, SpringPageDto } from "@/lib/api/types";
import { toBuyerOrder, toBuyerOrderListItem } from "@/lib/orders/order-api-mappers";
import { withMockLatency } from "@/mocks/mock-utils";
import {
  mockGetBuyerOrder,
  mockGetBuyerOrders,
  mockOrdersLatencyMs,
  mockResendOrderTickets,
} from "@/mocks/orders.mock";
import type {
  BuyerOrderListItemDto,
  OrderFilter,
  TicketEmailReceiptDto,
} from "@/types/order";
import type { ApiOrder, ApiOrderSummary } from "@/types/order-api";
import { clockOffset } from "./booking-service";

/** `status` query of Booking for each history filter; null when the contract has no such status. */
const ORDER_STATUS_QUERY: Record<OrderFilter, string | null | undefined> = {
  all: undefined,
  pending: "PENDING_PAYMENT",
  paid: "PAID",
  cancelled: "CANCELLED",
  // Refunds are a second axis of the order, not a `status`: Booking cannot filter by them yet.
  refunded: null,
};

/**
 * GET /orders (booking 11): the buyer's own orders, newest first. The page is 1-based on screen and
 * 0-based on the wire.
 * @throws ApiError `BOOKING_ORDER_STATUS_INVALID`, `ERR_PAGE_*`, 401, or any gateway failure
 */
export async function fetchBuyerOrders(
  filter: OrderFilter,
  page: number,
  signal?: AbortSignal,
): Promise<ApiResponse<BuyerOrderListItemDto[], PaginationMeta>> {
  if (isMockApiDomain("orders")) {
    return withMockLatency(
      () => mockGetBuyerOrders(filter, page, ORDERS_PAGE_SIZE),
      signal,
      mockOrdersLatencyMs(),
    );
  }
  const status = ORDER_STATUS_QUERY[filter];
  if (status === null) {
    return { data: [], meta: { total: 0, page, page_size: ORDERS_PAGE_SIZE, has_next: false } };
  }
  const params = new URLSearchParams({ page: String(page - 1), size: String(ORDERS_PAGE_SIZE) });
  if (status) params.set("status", status);
  const response = await apiRequest<SpringPageDto<ApiOrderSummary>>(`${API_PATHS.orders}?${params}`, { signal });
  const { content, totalElements, totalPages, size } = response.data;
  return {
    data: content.map(toBuyerOrderListItem),
    meta: { total: totalElements, page, page_size: size, has_next: page < totalPages },
  };
}

/**
 * GET /orders/{id} (booking 12): one order of the buyer with its items, payment state and tickets;
 * `serverTime` gives the clock offset of its countdown.
 * @throws ApiError `BOOKING_ORDER_NOT_FOUND` (404, also for another buyer's order),
 *   `BOOKING_ORDER_ID_INVALID` (400), or any gateway failure
 */
export async function fetchBuyerOrder(orderId: string, signal?: AbortSignal) {
  if (isMockApiDomain("orders")) {
    const response = await withMockLatency(
      () => mockGetBuyerOrder(orderId),
      signal,
      mockOrdersLatencyMs(),
    );
    return { ...response, clockOffsetMs: clockOffset(response.meta) };
  }
  const response = await apiRequest<ApiOrder>(`${API_PATHS.orders}/${encodeURIComponent(orderId)}`, { signal });
  return { data: toBuyerOrder(response.data), meta: response.meta, clockOffsetMs: clockOffset({ server_time: response.data.serverTime }) };
}

/**
 * POST /orders/{id}/ticket-emails (notification, 202): queues the ticket email again and returns its
 * server-owned cooldown.
 * @throws ApiError 404 `NOTIFICATION_ORDER_NOT_FOUND`, 403 `NOTIFICATION_ORDER_ACCESS_DENIED`,
 *   409 `NOTIFICATION_ORDER_NOT_PAID` or `NOTIFICATION_TICKETS_NOT_ISSUED`, 429
 *   `NOTIFICATION_TICKET_EMAIL_RATE_LIMITED`, 503 `NOTIFICATION_BOOKING_UNAVAILABLE`
 */
export async function resendOrderTickets(
  orderId: string,
): Promise<TicketEmailReceiptDto> {
  const response = isMockApiDomain("notifications")
    ? await withMockLatency(
        () => mockResendOrderTickets(orderId),
        undefined,
        900,
      )
    : await apiRequest<TicketEmailReceiptDto>(
        `${API_PATHS.orders}/${encodeURIComponent(orderId)}/ticket-emails`,
        { method: "POST" },
      );
  return response.data;
}
