import { API_PATHS, isMockApiDomain } from "@/config/api";
import type { AppLocale } from "@/i18n/routing";
import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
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
  BookingContextDto,
  CreateReservationBodyDto,
  CreateReservationRequestDto,
  Reservation,
  ReservationDto,
  ReservationResponseDto,
  Seat,
  SeatDto,
  ServerTimeMeta,
  SessionBooking,
  SessionBookingDto,
  SessionSeatDto,
} from "@/types/booking";
import { toReservationFromResponse, toSeats, toSessionBookingFromContext } from "./booking-mapper";
import { toEventSession, toTicketClass } from "./event-detail-service";

/**
 * Booking step 1 calls the real gateway unless the app runs in mock mode and the "booking" domain
 * is not listed in `NEXT_PUBLIC_API_REAL_DOMAINS`. The mock stays only because the checkout and
 * payment mocks still read its holds.
 */
const IS_BOOKING_MOCKED = isMockApiDomain("booking");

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

// Mock-only mappers: the snake_case shape the booking mock answers with.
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
 * booking-context and on creating a hold; empty when the buyer did not go through the waiting room.
 */
function queuePassHeaders(sessionId: string): Record<string, string> {
  const passId = readQueuePassId(sessionId);
  return passId ? { "X-Queue-Pass": passId } : {};
}

/**
 * Everything booking step 1 needs for one session: `GET /api/v1/event-sessions/{id}/booking-context`
 * plus `GET .../seats`, in parallel. The context leaves the availability of numbered ticket types
 * to the seats, and the seat map overview counts the free seats of each zone.
 * @throws ApiError `BOOKING_SESSION_NOT_FOUND` (404), `BOOKING_SESSION_ID_INVALID` (400),
 *   `GATEWAY_ADMISSION_REQUIRED` (403) when the event uses the waiting room and the buyer has no
 *   admission yet, or any gateway failure
 */
export async function fetchSessionBooking(params: {
  sessionId: string;
  locale: AppLocale;
  signal?: AbortSignal;
}): Promise<SessionBooking> {
  const { sessionId, locale, signal } = params;
  if (IS_BOOKING_MOCKED) {
    const response = await withMockLatency(() => mockGetSessionBooking(sessionId), signal);
    return toSessionBooking(response.data, response.meta, locale);
  }
  const [context, seats] = await Promise.all([
    apiRequest<BookingContextDto>(`${sessionPath(sessionId)}/booking-context`, {
      headers: queuePassHeaders(sessionId),
      signal,
    }),
    apiRequest<SessionSeatDto[]>(`${sessionPath(sessionId)}/seats`, { signal }),
  ]);
  const serverTime = Date.parse(context.data.serverTime);
  const offset = Number.isNaN(serverTime) ? 0 : serverTime - Date.now();
  return toSessionBookingFromContext(context.data, seats.data, locale, offset);
}

/**
 * Seats of one zone with their current state, polled for near real-time updates:
 * `GET /api/v1/event-sessions/{id}/seats?zoneId=`.
 */
export async function fetchZoneSeats(params: {
  sessionId: string;
  zoneId: string;
  signal?: AbortSignal;
}): Promise<Seat[]> {
  const { sessionId, zoneId, signal } = params;
  if (IS_BOOKING_MOCKED) {
    const response = await withMockLatency(() => mockGetZoneSeats(sessionId, zoneId), signal);
    return response.data.map(toSeat);
  }
  const query = new URLSearchParams({ zoneId });
  const response = await apiRequest<SessionSeatDto[]>(`${sessionPath(sessionId)}/seats?${query}`, { signal });
  return toSeats(response.data);
}

/**
 * Holds seats and GA tickets for 10 minutes (booking-reservation-business 2.2):
 * `POST /api/v1/reservations`. The server also checks the account limit and the orphan seat rule,
 * so the client checks are a convenience, not the guard. Never retried: it is not idempotent.
 * @throws ApiError `BOOKING_SEAT_UNAVAILABLE`, `BOOKING_TICKETS_SOLD_OUT`, `BOOKING_SALES_PAUSED`,
 *   `BOOKING_ORPHAN_SEAT`, `BOOKING_RESERVATION_ALREADY_ACTIVE` (409),
 *   `BOOKING_TICKET_LIMIT_EXCEEDED` (400), or any gateway failure
 */
export async function createReservation(request: CreateReservationRequestDto): Promise<Reservation> {
  let reservation: Reservation;
  if (IS_BOOKING_MOCKED) {
    const response = await withMockLatency(() => mockCreateReservation(request));
    reservation = toReservation(response.data, response.meta);
  } else {
    const body: CreateReservationBodyDto = {
      sessionId: request.session_id,
      seatIds: request.seat_ids,
      gaItems: request.ga_items.map((item) => ({ ticketTypeId: item.ticket_class_id, quantity: item.quantity })),
    };
    const response = await apiRequest<ReservationResponseDto>(API_PATHS.reservations, {
      method: "POST",
      headers: { ...JSON_HEADERS, ...queuePassHeaders(request.session_id) },
      body: JSON.stringify(body),
    });
    reservation = toReservationFromResponse(response.data);
  }
  // The gateway consumes the pass with the first successful hold.
  forgetQueuePass(request.session_id);
  return reservation;
}

/**
 * Current state of a hold, used after a reload to check it is still valid and to resync the
 * clock: `GET /api/v1/reservations/{id}`. A hold that was released or expired is reported like a
 * missing one, which is how the UI treats a hold that ended.
 * @throws ApiError `BOOKING_RESERVATION_NOT_FOUND` (404) once it expired or was released
 */
export async function fetchReservation(params: { reservationId: string; signal?: AbortSignal }): Promise<Reservation> {
  const { reservationId, signal } = params;
  if (IS_BOOKING_MOCKED) {
    const response = await withMockLatency(() => mockGetReservation(reservationId), signal);
    return toReservation(response.data, response.meta);
  }
  const response = await apiRequest<ReservationResponseDto>(reservationPath(reservationId), { signal });
  if (response.data.status !== "HELD") {
    throw new ApiError(API_ERROR_CODES.reservationNotFound, `Reservation is ${response.data.status}`, 404);
  }
  return toReservationFromResponse(response.data);
}

/**
 * Releases a hold at once so the tickets go back on sale: `DELETE /api/v1/reservations/{id}`,
 * idempotent (a hold that already ended answers 200).
 */
export async function releaseReservation(reservationId: string): Promise<void> {
  if (IS_BOOKING_MOCKED) {
    await withMockLatency(() => mockReleaseReservation(reservationId));
    return;
  }
  await apiRequest<ReservationResponseDto>(reservationPath(reservationId), { method: "DELETE" });
}
