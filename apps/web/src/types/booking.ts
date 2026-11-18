import type { EventStatus, LocalizedTextDto } from "./catalog";
import type { EventSession, EventSessionDto, EventSessionStatus, TicketClass, TicketClassDto } from "./event-detail";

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

/** `details[0]` of `BOOKING_SEAT_UNAVAILABLE` (409, booking 03): the seat that was refused. */
export interface SeatUnavailableDetailDto {
  seatId: string;
  label: string;
}

/** `details[0]` of `BOOKING_TICKETS_SOLD_OUT` (409, booking 03). */
export interface SoldOutDetailDto {
  ticketTypeId: string;
  remainingQuantity: number;
}

/** `details[0]` of `BOOKING_TICKET_LIMIT_EXCEEDED` (400, booking 03). */
export interface AccountLimitDetailDto {
  maxTicketsPerAccount: number;
  purchasedTicketCount: number;
}

// Real Booking payloads behind the gateway (docs/09-apis/requests/booking/01-05): camelCase, one
// envelope `{ data }`. The snake_case DTOs above only feed the mock; the service maps both to the
// UI models below.

/** Booking `LocalizedText`: English is optional. */
export interface BookingLocalizedTextDto {
  vi: string;
  en: string | null;
}

/** Code a hold would be refused with while `onSale` is false (booking-context 4-7). */
export type BookingUnavailableCode =
  | "BOOKING_SALES_PAUSED"
  | "BOOKING_SALE_ENDED"
  | "BOOKING_SALE_NOT_STARTED"
  | "BOOKING_SESSION_NOT_ON_SALE";

export interface BookingContextTicketTypeDto {
  id: string;
  name: BookingLocalizedTextDto;
  seatType: "NUMBERED" | "GA";
  /** List price, VND integer. */
  price: number;
  maxPerOrder: number;
  saleStartAt: string;
  saleEndAt: string;
  onSale: boolean;
  zoneIds: string[];
  /** GA tickets left; null for NUMBERED (read per seat). */
  availableQuantity: number | null;
  priceTiers: {
    priceTierId: string;
    type: "TIME" | "QUANTITY";
    price: number;
    startsAt: string | null;
    endsAt: string | null;
    quantity: number | null;
  }[];
  groupDiscounts: {
    groupDiscountId: string;
    minQuantity: number;
    discountType: "PERCENTAGE" | "FIXED_AMOUNT";
    discountRateBp: number | null;
    discountAmount: number | null;
  }[];
}

/** `GET /api/v1/event-sessions/{sessionId}/booking-context`. */
export interface BookingContextDto {
  serverTime: string;
  onSale: boolean;
  unavailableCode?: BookingUnavailableCode | null;
  event: {
    id: string;
    slug: string;
    name: BookingLocalizedTextDto;
    /** Null when Catalog sent no venue. */
    venueName: BookingLocalizedTextDto | null;
    status: EventStatus;
    saleStartAt: string | null;
    saleEndAt: string | null;
    salesPaused: boolean;
    currency: string;
    waitingRoomEnabled: boolean;
    recipientIdentityRequired: boolean;
  };
  session: {
    id: string;
    sessionNo: number;
    startsAt: string;
    endsAt: string;
    status: EventSessionStatus;
    seatMapId: string | null;
    /** Zones only (no canvas size, stage or shape); null when Catalog sent no zones. */
    seatMap: {
      zones: {
        id: string;
        name: string;
        /** Null when Catalog has no colour. */
        color: string | null;
        type: "SEATED" | "GA";
        /** Null for a SEATED zone. */
        capacity: number | null;
        /** Null when no ticket type sells the zone. */
        availableCount: number | null;
      }[];
    } | null;
  };
  ticketTypes: BookingContextTicketTypeDto[];
  account: {
    maxTicketsPerAccount: number;
    purchasedTicketCount: number;
    heldTicketCount: number;
    remainingTicketCount: number;
    activeReservation: { reservationId: string; sessionId: string; expiresAt: string } | null;
  };
}

/** `GET /api/v1/event-sessions/{sessionId}/seats?zoneId=`. */
export interface SessionSeatDto {
  seatId: string;
  zoneId: string;
  ticketTypeId: string;
  rowLabel: string | null;
  colNumber: number | null;
  label: string;
  /** Canvas position of the seat; null when Catalog stored none. */
  x: number | null;
  y: number | null;
  /** `HELD` and `SOLD` are both unavailable to the buyer. */
  status: "AVAILABLE" | "HELD" | "SOLD";
}

/** Body of `POST /api/v1/reservations`. */
export interface CreateReservationBodyDto {
  sessionId: string;
  seatIds: string[];
  gaItems: { ticketTypeId: string; quantity: number }[];
}

/** Response of `POST|GET|DELETE /api/v1/reservations[/{id}]`. */
export interface ReservationResponseDto {
  reservationId: string;
  eventId: string;
  sessionId: string;
  status: "HELD" | "RELEASED" | "EXPIRED";
  createdAt: string;
  expiresAt: string;
  remainingSeconds: number;
  /** UTC ISO 8601: the gateway clock when it answered; drives the countdown. */
  serverTime: string;
  totalQuantity: number;
  currency: string;
  seats: {
    seatId: string;
    label: string;
    rowLabel: string | null;
    colNumber: number | null;
    zoneId: string;
    ticketTypeId: string;
    ticketTypeName: BookingLocalizedTextDto;
    listPrice: number;
  }[];
  gaItems: { ticketTypeId: string; ticketTypeName: BookingLocalizedTextDto; quantity: number; listPrice: number }[];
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
