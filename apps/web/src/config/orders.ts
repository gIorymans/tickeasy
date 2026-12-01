import type { OrderFilter } from "@/types/order";

export const ORDERS_PAGE_SIZE = 6;
export const ORDERS_REFRESH_MS = 15_000;
export const ORDER_ERROR_CODES = {
  unavailable: "NOTIFICATION_BOOKING_UNAVAILABLE",
  ticketsUnavailable: "NOTIFICATION_TICKETS_NOT_ISSUED",
  emailUnavailable: "NOTIFICATION_BOOKING_UNAVAILABLE",
  emailRateLimited: "NOTIFICATION_TICKET_EMAIL_RATE_LIMITED",
} as const;
export const ORDER_FILTERS: readonly OrderFilter[] = [
  "all",
  "pending",
  "paid",
  "cancelled",
  "refunded",
];

/** Detail of the buyer's own order, protected by the shared /orders guard. */
export function orderDetailPath(orderId: string): string {
  return `/orders/${encodeURIComponent(orderId)}`;
}

/** Parse shareable list state; reject unsupported filters and unbounded page numbers. */
export function parseOrderQuery(params: Pick<URLSearchParams, "get">): {
  filter: OrderFilter;
  page: number;
} {
  const filter =
    ORDER_FILTERS.find((value) => value === params.get("status")) ?? "all";
  const value = Number(params.get("page") ?? 1);
  const page =
    Number.isSafeInteger(value) && value >= 1 && value <= 100_000 ? value : 1;
  return { filter, page };
}
