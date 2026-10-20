import type { EventStatus, LocalizedTextDto } from "./catalog";
import type { EventSession, EventSessionDto, TicketClass, TicketClassDto } from "./event-detail";

// Assumed gateway payloads of booking step 1 (FR22, FR23). docs/03-architecture has no reservation
// flow yet (ticket-reservation-flow.md is empty), so the contract below is inferred from
// catalog-service (`seat_maps`, `seats`, `events.ticketClasses`) and booking-service (Redis
// `seat_lock`, `inventory_ga`, `reservation`). Fields marked "Assumed" are not in docs/07-databases.

/** Values of catalog-service `seat_maps.zones[].type`. */
export type ZoneType = "SEATED" | "GA";

/** Assumed: rectangle in seat map units, drawn by the organizer in the seat map builder. */
export interface MapRectDto {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SeatMapZoneDto {
  id: string;
  name: string;
  /** Organizer-picked hex colour (`seat_maps.zones[].color`), not a design token. */
  color: string;
  type: ZoneType;
  /** Only for `GA` zones. */
  capacity: number | null;
  /** Assumed. */
  shape: MapRectDto;
  /** Assumed: seats (SEATED) or tickets (GA) still free in this session, from booking inventory. */
  available_count: number;
}

/** The session's copy of the seat map (event-management-business 2.2). */
export interface SeatMapDto {
  id: string;
  name: string;
  /** Assumed: drawing size in map units. */
  width: number;
  height: number;
  /** Assumed: stage position, so buyers can see where the show faces. */
  stage: MapRectDto;
  zones: SeatMapZoneDto[];
}

/** Assumed: GA counter (`inventory_ga`) or free seats of one ticket class in this session. */
export interface TicketInventoryDto {
  ticket_class_id: string;
  remaining_quantity: number;
}

/** Hold of the current account that is still valid (Redis `reservation`). */
export interface ReservationSummaryDto {
  id: string;
  session_id: string;
  /** UTC ISO 8601. */
  expires_at: string;
}

/**
 * Assumed: `GET /api/v1/event-sessions/{sessionId}/booking-context`, everything step 1 needs in
 * one read. Ticket classes reuse the event detail payload so prices match the event page.
 */
export interface SessionBookingDto {
  event: {
    id: string;
    slug: string;
    name: LocalizedTextDto;
    venue_name: LocalizedTextDto;
    status: EventStatus;
    is_sale_paused: boolean;
    max_tickets_per_account: number;
  };
  session: EventSessionDto;
  ticket_classes: TicketClassDto[];
  inventory: TicketInventoryDto[];
  /** Null when the event sells GA tickets only. */
  seat_map: SeatMapDto | null;
  /** Assumed: tickets of paid orders this account already has for the event (rule 2.1 limit). */
  purchased_ticket_count: number;
  /** Assumed: a hold of this account for any session of the event, if one is still valid. */
  active_reservation: ReservationSummaryDto | null;
}

/** Response `meta` of booking reads: the gateway clock, so countdowns follow server time. */
export interface ServerTimeMeta {
  /** UTC ISO 8601. */
  server_time: string;
}

/**
 * State of one seat for other buyers: `UNAVAILABLE` covers sold seats and seats another buyer
 * holds (booking-reservation-business 2.2), which the buyer cannot tell apart or pick.
 */
export type SeatStatus = "AVAILABLE" | "UNAVAILABLE";

/** Assumed: `GET /api/v1/event-sessions/{sessionId}/seats?zone_id=`, polled for live updates. */
export interface SeatDto {
  id: string;
  zone_id: string;
  /** `seats.row`, e.g. `F`. */
  row: string;
  /** `seats.col`, the seat number. */
  col: number;
  /** `seats.label`, e.g. `F5`. */
  label: string;
  /** Assumed: grid position from the seat map builder; a gap in `x` is an aisle. */
  x: number;
  y: number;
  status: SeatStatus;
}

/** Assumed body of `POST /api/v1/reservations`. */
export interface CreateReservationRequestDto {
  session_id: string;
  seat_ids: string[];
  ga_items: { ticket_class_id: string; quantity: number }[];
}

export interface ReservationItemDto {
  ticket_class_id: string;
  seat_id: string | null;
  seat_label: string | null;
  quantity: number;
}

/** Assumed: response of `POST /api/v1/reservations` and `GET /api/v1/reservations/{id}`. */
export interface ReservationDto {
  id: string;
  session_id: string;
  event_id: string;
  /** UTC ISO 8601; the hold lasts 10 minutes (booking-reservation-business 2.2). */
  expires_at: string;
  items: ReservationItemDto[];
}

/** Assumed `details[0]` of `BOOKING_SEAT_UNAVAILABLE` (409). */
export interface SeatUnavailableDetailDto {
  seat_id: string;
  seat_label: string;
}

/** Assumed `details[0]` of `BOOKING_TICKETS_SOLD_OUT` (409). */
export interface SoldOutDetailDto {
  ticket_class_id: string;
  remaining_quantity: number;
}

/** Assumed `details[0]` of `BOOKING_ACCOUNT_LIMIT_EXCEEDED` (422). */
export interface AccountLimitDetailDto {
  max_tickets_per_account: number;
  purchased_ticket_count: number;
}

export interface MapRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SeatZone {
  id: string;
  name: string;
  color: string;
  type: ZoneType;
  capacity: number | null;
  shape: MapRect;
  availableCount: number;
  /** Ticket class sold in this zone; null when no class uses it. */
  ticketClassId: string | null;
}

export interface SeatMap {
  width: number;
  height: number;
  stage: MapRect;
  zones: SeatZone[];
}

export interface ReservationSummary {
  id: string;
  sessionId: string;
  expiresAt: string;
}

/** Booking context localized for the current UI language. */
export interface SessionBooking {
  event: {
    id: string;
    slug: string;
    name: string;
    venueName: string;
    status: EventStatus;
    isSalePaused: boolean;
    maxTicketsPerAccount: number;
  };
  session: EventSession;
  ticketClasses: TicketClass[];
  /** Remaining tickets by ticket class id. */
  remainingByClass: Record<string, number>;
  seatMap: SeatMap | null;
  purchasedTicketCount: number;
  activeReservation: ReservationSummary | null;
  /** Gateway clock minus the browser clock when the context arrived, in milliseconds. */
  clockOffsetMs: number;
}

export interface Seat {
  id: string;
  zoneId: string;
  row: string;
  col: number;
  label: string;
  x: number;
  y: number;
  isAvailable: boolean;
}

export interface Reservation {
  id: string;
  sessionId: string;
  eventId: string;
  expiresAt: string;
  /** Gateway clock minus the browser clock, so the countdown follows `expiresAt` on the server. */
  clockOffsetMs: number;
}
