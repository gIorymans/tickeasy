import { API_PATHS } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import { toQrCredentialDto, toTicketDetailDto, toTicketDto } from "@/lib/tickets/ticket-api-mappers";
import type { QrCredentialDto, TicketDetailDto, TicketDto } from "@/types/ticket";
import type { ApiQrCredential, ApiTicketDetail, ApiTicketPage, ApiTicketTimeframe } from "@/types/ticket-api";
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

/** Largest page the services accept (`ERR_PAGE_SIZE` above it). */
const MAX_PAGE_SIZE = 100;

function ticketsQuery(timeframe: ApiTicketTimeframe, page: number, size: number): string {
  return new URLSearchParams({ timeframe, page: String(page), size: String(size) }).toString();
}

/**
 * Every ticket of the buyer whose session is not over yet:
 * `GET /api/v1/accounts/me/tickets?timeframe=UPCOMING`, 100 per page, the other pages in parallel.
 * @throws ApiError `CLIENT_NETWORK_ERROR` when the gateway cannot be reached, or any gateway failure
 */
export async function fetchUpcomingTickets(signal?: AbortSignal): Promise<TicketBatch> {
  const first = await apiRequest<ApiTicketPage>(
    `${API_PATHS.myTickets}?${ticketsQuery("UPCOMING", 0, MAX_PAGE_SIZE)}`,
    { signal },
  );
  const others = await Promise.all(
    Array.from({ length: Math.max(first.data.totalPages - 1, 0) }, (_, index) =>
      apiRequest<ApiTicketPage>(
        `${API_PATHS.myTickets}?${ticketsQuery("UPCOMING", index + 1, MAX_PAGE_SIZE)}`,
        { signal },
      ),
    ),
  );
  const tickets = [first, ...others]
    .flatMap((response) => response.data.content)
    .map(toTicketDto);
  return { tickets, clockOffsetMs: clockOffset({ server_time: first.data.serverTime }) };
}

/**
 * One page of the buyer's tickets whose session is over:
 * `GET /api/v1/accounts/me/tickets?timeframe=PAST`.
 * @param params.page 1-based on screen; the wire is 0-based
 * @throws ApiError `CLIENT_NETWORK_ERROR` when the gateway cannot be reached, or any gateway failure
 */
export async function fetchPastTickets(params: {
  page: number;
  pageSize: number;
  signal?: AbortSignal;
}): Promise<PastTicketPage> {
  const { page, pageSize, signal } = params;
  const response = await apiRequest<ApiTicketPage>(
    `${API_PATHS.myTickets}?${ticketsQuery("PAST", page - 1, pageSize)}`,
    { signal },
  );
  return {
    tickets: response.data.content.map(toTicketDto),
    clockOffsetMs: clockOffset({ server_time: response.data.serverTime }),
    page,
    hasNext: page < response.data.totalPages,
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
  const response = await apiRequest<ApiQrCredential>(
    `${API_PATHS.tickets}/${encodeURIComponent(ticketId)}/qr-credential`,
    { signal },
  );
  return {
    credential: toQrCredentialDto(response.data),
    clockOffsetMs: clockOffset({ server_time: response.data.serverTime }),
  };
}

/** Ticket detail with the gateway clock offset it was read with. */
export interface TicketDetailResult {
  detail: TicketDetailDto;
  clockOffsetMs: number;
}

/**
 * One ticket of the buyer with its check-in times and recipient: `GET /api/v1/tickets/{ticketId}`.
 * @throws ApiError `TICKET_NOT_FOUND` (404), `TICKET_ACCESS_DENIED` (403), `CLIENT_NETWORK_ERROR`,
 *   or any gateway failure
 */
export async function fetchTicketDetail(ticketId: string, signal?: AbortSignal): Promise<TicketDetailResult> {
  const response = await apiRequest<ApiTicketDetail>(`${API_PATHS.tickets}/${encodeURIComponent(ticketId)}`, {
    signal,
  });
  return {
    detail: toTicketDetailDto(response.data),
    clockOffsetMs: clockOffset({ server_time: response.data.serverTime }),
  };
}
