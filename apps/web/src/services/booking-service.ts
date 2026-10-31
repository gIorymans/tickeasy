import { API_PATHS, IS_MOCK_API } from "@/config/api";
import type { AppLocale } from "@/i18n/routing";
import { apiRequest } from "@/lib/api/client";
import { forgetQueuePass, readQueuePassId } from "@/lib/waiting-room/entry-storage";
import {
  mockCreateReservation,
  mockGetReservation,
  mockGetSessionBooking,
  mockGetZoneSeats,
  mockReleaseReservation,
} from "@/mocks/booking.mock";
import { withMockLatency } from "@/mocks/mock-utils";
import type {
  CreateReservationRequestDto,
  Reservation,
  ReservationDto,
  Seat,
  SeatDto,
  ServerTimeMeta,
  SessionBooking,
  SessionBookingDto,
} from "@/types/booking";
import { toEventSession, toTicketClass } from "./event-detail-service";

const JSON_HEADERS = { "Content-Type": "application/json" };

function sessionPath(sessionId: string): string {
  return `${API_PATHS.eventSessions}/${encodeURIComponent(sessionId)}`;
}

function reservationPath(reservationId: string): string {
  return `${API_PATHS.reservations}/${encodeURIComponent(reservationId)}`;
}

/**
 * Gateway clock minus the browser clock. Taken when the response arrives, so network latency
 * makes the countdown end slightly early rather than late.
 */
export function clockOffset(meta: ServerTimeMeta): number {
  const serverTime = Date.parse(meta.server_time);
  return Number.isNaN(serverTime) ? 0 : serverTime - Date.now();
}

function toSessionBooking(dto: SessionBookingDto, meta: ServerTimeMeta, locale: AppLocale): SessionBooking {
  const ticketClasses = dto.ticket_classes.map((item) => toTicketClass(item, locale));
  const classOfZone = (zoneId: string) =>
    ticketClasses.find((item) => item.zoneIds.includes(zoneId))?.id ?? null;
  return {
    event: {
      id: dto.event.id,
      slug: dto.event.slug,
      name: dto.event.name[locale],
      venueName: dto.event.venue_name[locale],
      status: dto.event.status,
      isSalePaused: dto.event.is_sale_paused,
      maxTicketsPerAccount: dto.event.max_tickets_per_account,
    },
    session: toEventSession(dto.session),
    ticketClasses,
    remainingByClass: Object.fromEntries(
      dto.inventory.map((item) => [item.ticket_class_id, item.remaining_quantity]),
    ),
    seatMap: dto.seat_map && {
      width: dto.seat_map.width,
      height: dto.seat_map.height,
      stage: dto.seat_map.stage,
      zones: dto.seat_map.zones.map((zone) => ({
        id: zone.id,
        name: zone.name,
        color: zone.color,
        type: zone.type,
        capacity: zone.capacity,
        shape: zone.shape,
        availableCount: zone.available_count,
        ticketClassId: classOfZone(zone.id),
      })),
    },
    purchasedTicketCount: dto.purchased_ticket_count,
    activeReservation: dto.active_reservation && {
      id: dto.active_reservation.id,
      sessionId: dto.active_reservation.session_id,
      expiresAt: dto.active_reservation.expires_at,
    },
    clockOffsetMs: clockOffset(meta),
  };
}

function toSeat(dto: SeatDto): Seat {
  return {
    id: dto.id,
    zoneId: dto.zone_id,
    row: dto.row,
    col: dto.col,
    label: dto.label,
    x: dto.x,
    y: dto.y,
    isAvailable: dto.status === "AVAILABLE",
  };
}

function toReservation(dto: ReservationDto, meta: ServerTimeMeta): Reservation {
  return {
    id: dto.id,
    sessionId: dto.session_id,
    eventId: dto.event_id,
    expiresAt: dto.expires_at,
    clockOffsetMs: clockOffset(meta),
  };
}

/**
 * Header with the waiting room queue pass of a session (ticket-reservation-flow.md 2.1), sent on
 * every booking step 1 call; empty when the buyer did not go through the waiting room.
 */
function queuePassHeaders(sessionId: string): Record<string, string> {
  const passId = readQueuePassId(sessionId);
  return passId ? { "X-Queue-Pass": passId } : {};
}

/**
 * Everything booking step 1 needs for one session. Assumed gateway contract:
 * `GET /api/v1/event-sessions/{sessionId}/booking-context`.
 * @throws ApiError `CATALOG_SESSION_NOT_FOUND` (404), `GATEWAY_ADMISSION_REQUIRED` (403) when the
 *   event uses the waiting room and the buyer has no admission yet, or any gateway failure
 */
export async function fetchSessionBooking(params: {
  sessionId: string;
  locale: AppLocale;
  signal?: AbortSignal;
}): Promise<SessionBooking> {
  const { sessionId, locale, signal } = params;
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetSessionBooking(sessionId), signal)
    : await apiRequest<SessionBookingDto, ServerTimeMeta>(`${sessionPath(sessionId)}/booking-context`, {
        headers: queuePassHeaders(sessionId),
        signal,
      });
  return toSessionBooking(response.data, response.meta, locale);
}

/**
 * Seats of one zone with their current state, polled for near real-time updates. Assumed
 * gateway contract: `GET /api/v1/event-sessions/{sessionId}/seats?zone_id=`.
 */
export async function fetchZoneSeats(params: {
  sessionId: string;
  zoneId: string;
  signal?: AbortSignal;
}): Promise<Seat[]> {
  const { sessionId, zoneId, signal } = params;
  const query = new URLSearchParams({ zone_id: zoneId });
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetZoneSeats(sessionId, zoneId), signal)
    : await apiRequest<SeatDto[]>(`${sessionPath(sessionId)}/seats?${query}`, { signal });
  return response.data.map(toSeat);
}

/**
 * Holds seats and GA tickets for 10 minutes (booking-reservation-business 2.2). Assumed gateway
 * contract: `POST /api/v1/reservations`; the gateway also checks the account limit and the orphan
 * seat rule, so the client checks are a convenience, not the guard.
 * @throws ApiError `BOOKING_SEAT_UNAVAILABLE`, `BOOKING_TICKETS_SOLD_OUT`, `BOOKING_SALE_PAUSED`,
 *   `BOOKING_ORPHAN_SEAT`, `BOOKING_ACTIVE_RESERVATION_EXISTS` (409),
 *   `BOOKING_ACCOUNT_LIMIT_EXCEEDED` (422), or any gateway failure
 */
export async function createReservation(request: CreateReservationRequestDto): Promise<Reservation> {
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockCreateReservation(request))
    : await apiRequest<ReservationDto, ServerTimeMeta>(API_PATHS.reservations, {
        method: "POST",
        headers: { ...JSON_HEADERS, ...queuePassHeaders(request.session_id) },
        body: JSON.stringify(request),
      });
  // The gateway consumes the pass with the first successful hold.
  forgetQueuePass(request.session_id);
  return toReservation(response.data, response.meta);
}

/**
 * Current state of a hold, used after a reload to check it is still valid and to resync the clock.
 * Assumed gateway contract: `GET /api/v1/reservations/{id}`.
 * @throws ApiError `BOOKING_RESERVATION_NOT_FOUND` (404) once it expired or was released
 */
export async function fetchReservation(params: { reservationId: string; signal?: AbortSignal }): Promise<Reservation> {
  const { reservationId, signal } = params;
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetReservation(reservationId), signal)
    : await apiRequest<ReservationDto, ServerTimeMeta>(reservationPath(reservationId), { signal });
  return toReservation(response.data, response.meta);
}

/**
 * Releases a hold at once so the tickets go back on sale. Assumed gateway contract:
 * `DELETE /api/v1/reservations/{id}`, idempotent.
 */
export async function releaseReservation(reservationId: string): Promise<void> {
  if (IS_MOCK_API) {
    await withMockLatency(() => mockReleaseReservation(reservationId));
    return;
  }
  await apiRequest<null>(reservationPath(reservationId), { method: "DELETE" });
}
