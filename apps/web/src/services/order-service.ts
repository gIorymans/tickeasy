import { API_PATHS, IS_MOCK_API } from "@/config/api";
import { ORDERS_PAGE_SIZE } from "@/config/orders";
import { apiRequest } from "@/lib/api/client";
import type { PaginationMeta } from "@/lib/api/types";
import { withMockLatency } from "@/mocks/mock-utils";
import {
  mockGetBuyerOrder,
  mockGetBuyerOrders,
  mockOrdersLatencyMs,
  mockResendOrderTickets,
} from "@/mocks/orders.mock";
import type { ServerTimeMeta } from "@/types/booking";
import type {
  BuyerOrderDto,
  OrderFilter,
  TicketEmailReceiptDto,
} from "@/types/order";
import { clockOffset } from "./booking-service";

/** GET /orders, scoped to the authenticated buyer by the gateway; returns standard pagination. */
export async function fetchBuyerOrders(
  filter: OrderFilter,
  page: number,
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({
    status: filter,
    page: String(page),
    page_size: String(ORDERS_PAGE_SIZE),
  });
  return IS_MOCK_API
    ? withMockLatency(
        () => mockGetBuyerOrders(filter, page, ORDERS_PAGE_SIZE),
        signal,
        mockOrdersLatencyMs(),
      )
    : apiRequest<BuyerOrderDto[], PaginationMeta & ServerTimeMeta>(
        `${API_PATHS.orders}?${params}`,
        { signal },
      );
}

/** GET /orders/{id}, composed snapshot for the buyer detail; throws 403/404 or gateway errors. */
export async function fetchBuyerOrder(orderId: string, signal?: AbortSignal) {
  const response = IS_MOCK_API
    ? await withMockLatency(
        () => mockGetBuyerOrder(orderId),
        signal,
        mockOrdersLatencyMs(),
      )
    : await apiRequest<BuyerOrderDto, ServerTimeMeta>(
        `${API_PATHS.orders}/${encodeURIComponent(orderId)}`,
        { signal },
      );
  return { ...response, clockOffsetMs: clockOffset(response.meta) };
}

/** Assumed POST /orders/{id}/ticket-emails; queues delivery, returning its server-owned cooldown. */
export async function resendOrderTickets(
  orderId: string,
): Promise<TicketEmailReceiptDto> {
  const response = IS_MOCK_API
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
