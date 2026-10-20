import { API_PATHS, IS_MOCK_API } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import type { PaginationMeta } from "@/lib/api/types";
import { withMockLatency } from "@/mocks/mock-utils";
import {
  mockGetCancellationQuote,
  mockGetPastTickets,
  mockGetQrCredential,
  mockGetTicketDetail,
  mockGetUpcomingTickets,
  mockTicketsLatencyMs,
} from "@/mocks/tickets.mock";
import type { ServerTimeMeta } from "@/types/booking";
import type { CancellationQuoteDto, QrCredentialDto, TicketDetailDto, TicketDto } from "@/types/ticket";
import { clockOffset } from "./booking-service";

/**
 * Tickets as the gateway sent them, kept in its payload shape so the offline wallet can store them
 * and every UI language can be rendered from the same copy.
 */
export interface TicketBatch {
  tickets: TicketDto[];
  /** Gateway clock minus browser clock when the batch was read. */
  clockOffsetMs: number;
}

export interface PastTicketPage extends TicketBatch {
  page: number;
  hasNext: boolean;
}

/**
 * Every ticket of the buyer whose session is not over yet. Assumed contract:
 * `GET /api/v1/accounts/me/tickets?timeframe=upcoming`.
 * @throws ApiError `CLIENT_NETWORK_ERROR` when the gateway cannot be reached, or any gateway failure
 */
export async function fetchUpcomingTickets(signal?: AbortSignal): Promise<TicketBatch> {
  const query = new URLSearchParams({ timeframe: "upcoming" });
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetUpcomingTickets(), signal, mockTicketsLatencyMs())
    : await apiRequest<TicketDto[], ServerTimeMeta>(`${API_PATHS.myTickets}?${query}`, { signal });
  return { tickets: response.data, clockOffsetMs: clockOffset(response.meta) };
}

/**
 * One page of the buyer's tickets whose session is over, newest session first; the gateway pages
 * by order so the tickets of one order stay together. Assumed contract:
 * `GET /api/v1/accounts/me/tickets?timeframe=past&page=&page_size=`.
 * @throws ApiError `CLIENT_NETWORK_ERROR` when the gateway cannot be reached, or any gateway failure
 */
export async function fetchPastTickets(params: {
  page: number;
  pageSize: number;
  signal?: AbortSignal;
}): Promise<PastTicketPage> {
  const { page, pageSize, signal } = params;
  const query = new URLSearchParams({ timeframe: "past", page: String(page), page_size: String(pageSize) });
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetPastTickets(page, pageSize), signal, mockTicketsLatencyMs())
    : await apiRequest<TicketDto[], PaginationMeta & ServerTimeMeta>(`${API_PATHS.myTickets}?${query}`, { signal });
  return {
    tickets: response.data,
    clockOffsetMs: clockOffset(response.meta),
    page: response.meta.page,
    hasNext: response.meta.has_next,
  };
}

/** QR credential of one ticket with the gateway clock offset it was read with. */
export interface QrCredentialResult {
  credential: QrCredentialDto;
  clockOffsetMs: number;
}

/**
 * QR state of one ticket and, while it is `ACTIVE`, the key the device signs QR codes with
 * (dynamic-qr-flow.md 1.1). The key must never be logged.
 * @throws ApiError `TICKET_NOT_FOUND` (404), `TICKET_ACCESS_DENIED` (403), or any gateway failure
 */
export async function fetchQrCredential(ticketId: string, signal?: AbortSignal): Promise<QrCredentialResult> {
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetQrCredential(ticketId), signal)
    : await apiRequest<QrCredentialDto, ServerTimeMeta>(
        `${API_PATHS.tickets}/${encodeURIComponent(ticketId)}/qr-credential`,
        { signal },
      );
  return { credential: response.data, clockOffsetMs: clockOffset(response.meta) };
}

/** Ticket detail with the gateway clock offset it was read with. */
export interface TicketDetailResult {
  detail: TicketDetailDto;
  clockOffsetMs: number;
}

/**
 * One ticket of the buyer with its venue, check-in times, gate, recipient and the refund policy of
 * its order. Assumed contract: `GET /api/v1/tickets/{ticketId}`.
 * @throws ApiError `TICKET_NOT_FOUND` (404), `TICKET_ACCESS_DENIED` (403), `CLIENT_NETWORK_ERROR`,
 *   or any gateway failure
 */
export async function fetchTicketDetail(ticketId: string, signal?: AbortSignal): Promise<TicketDetailResult> {
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetTicketDetail(ticketId), signal, mockTicketsLatencyMs())
    : await apiRequest<TicketDetailDto, ServerTimeMeta>(`${API_PATHS.tickets}/${encodeURIComponent(ticketId)}`, {
        signal,
      });
  return { detail: response.data, clockOffsetMs: clockOffset(response.meta) };
}

/**
 * Whether the buyer may ask to cancel the order now (buyer-order-cancellation-flow.md 6). Only for
 * display: the gateway checks again when the request is sent.
 * @throws ApiError `BOOKING_ORDER_NOT_FOUND` (404), `CLIENT_NETWORK_ERROR`, or any gateway failure
 */
export async function fetchCancellationQuote(orderId: string, signal?: AbortSignal): Promise<CancellationQuoteDto> {
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetCancellationQuote(orderId), signal)
    : await apiRequest<CancellationQuoteDto>(
        `${API_PATHS.orders}/${encodeURIComponent(orderId)}/cancellation-quote`,
        { signal },
      );
  return response.data;
}
