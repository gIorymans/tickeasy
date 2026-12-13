import type { AppLocale } from "@/i18n/routing";
import type { TicketClass } from "@/types/event-detail";
import type {
  BookingContextDto,
  BookingContextTicketTypeDto,
  MapRect,
  Reservation,
  ReservationResponseDto,
  Seat,
  SeatMap,
  SeatZone,
  SessionBooking,
  SessionSeatDto,
} from "@/types/booking";
import { toLocalizedText } from "./catalog-service";

// Maps the real Booking payloads (docs/09-apis/requests/booking) to the UI models of step 1. The
// API sends the zones (name, colour, type, availability) and seat coordinates but no canvas size,
// stage or zone shape, so the overview layout below is derived on the client; it carries no
// business meaning. Without zones the zones are derived from the ticket types instead.

const MAP_WIDTH = 600;
const MAP_MARGIN = 24;
const ZONE_GAP = 20;
const ZONE_HEIGHT = 140;
const ZONES_TOP = 96;
const STAGE: MapRect = { x: 150, y: 20, width: 300, height: 48 };

/** Zone colours from the organizer presets (ORGANIZATION_DESIGN.md), assigned by zone order. */
const ZONE_COLORS = ["#2E6BD6", "#7A3FC4", "#1F7A8C", "#B8327A", "#8A6D1F", "#2E7D32", "#C2410C"];

/** Price tier in effect at `now`, the lowest when several overlap. */
function toEarlyBird(tiers: BookingContextTicketTypeDto["priceTiers"], now: number): TicketClass["earlyBird"] {
  const active = tiers.filter(
    (tier) =>
      (!tier.startsAt || Date.parse(tier.startsAt) <= now) && (!tier.endsAt || now < Date.parse(tier.endsAt)),
  );
  const best = active.reduce<(typeof active)[number] | null>(
    (lowest, tier) => (!lowest || tier.price < lowest.price ? tier : lowest),
    null,
  );
  return best && { price: best.price, endsAt: best.endsAt, remainingQuantity: null };
}

interface ZoneDraft {
  id: string;
  type: SeatZone["type"];
  names: string[];
  availableCount: number;
  ticketClassId: string | null;
  /** Zone colour from the seat map; null falls back to a preset by order. */
  color: string | null;
  capacity: number | null;
}

function buildSeatMap(
  ticketTypes: BookingContextTicketTypeDto[],
  classes: TicketClass[],
  seats: readonly Seat[],
  apiZones: NonNullable<BookingContextDto["session"]["seatMap"]>["zones"] | undefined,
): SeatMap | null {
  if (!ticketTypes.some((type) => type.seatType === "NUMBERED")) return null;

  const zones = new Map<string, ZoneDraft>();
  if (apiZones && apiZones.length > 0) {
    // Real zones: name, colour, type and availability come from the API.
    for (const zone of apiZones) {
      const index = ticketTypes.findIndex((type) => type.zoneIds.includes(zone.id));
      zones.set(zone.id, {
        id: zone.id,
        type: zone.type,
        names: [zone.name],
        availableCount: zone.availableCount ?? 0,
        ticketClassId: classes[index]?.id ?? null,
        color: zone.color,
        capacity: zone.capacity,
      });
    }
  } else {
    ticketTypes.forEach((type, index) => {
      const ticketClass = classes[index];
      for (const zoneId of type.zoneIds) {
        const zone = zones.get(zoneId) ?? {
          id: zoneId,
          type: "GA",
          names: [],
          availableCount: 0,
          ticketClassId: null,
          color: null,
          capacity: null,
        };
        if (type.seatType === "NUMBERED") zone.type = "SEATED";
        else zone.availableCount += type.availableQuantity ?? 0;
        if (ticketClass && !zone.names.includes(ticketClass.name)) zone.names.push(ticketClass.name);
        zone.ticketClassId ??= ticketClass?.id ?? null;
        zones.set(zoneId, zone);
      }
    });
    for (const seat of seats) {
      const zone = zones.get(seat.zoneId);
      if (zone?.type === "SEATED" && seat.isAvailable) zone.availableCount += 1;
    }
  }

  // Seated zones first, like the seat selection expects.
  const ordered = [...zones.values()].sort((a, b) => Number(a.type === "GA") - Number(b.type === "GA"));
  const columns = ordered.length === 1 ? 1 : 2;
  const zoneWidth = (MAP_WIDTH - 2 * MAP_MARGIN - (columns - 1) * ZONE_GAP) / columns;
  const rows = Math.ceil(ordered.length / columns);

  return {
    width: MAP_WIDTH,
    height: ZONES_TOP + rows * ZONE_HEIGHT + (rows - 1) * ZONE_GAP + MAP_MARGIN,
    stage: STAGE,
    zones: ordered.map((zone, index) => ({
      id: zone.id,
      name: zone.names.join(" / ") || zone.id,
      color: zone.color ?? ZONE_COLORS[index % ZONE_COLORS.length] ?? "#2E6BD6",
      type: zone.type,
      capacity: zone.capacity,
      shape: {
        x: MAP_MARGIN + (index % columns) * (zoneWidth + ZONE_GAP),
        y: ZONES_TOP + Math.floor(index / columns) * (ZONE_HEIGHT + ZONE_GAP),
        width: zoneWidth,
        height: ZONE_HEIGHT,
      },
      availableCount: zone.availableCount,
      ticketClassId: zone.ticketClassId,
    })),
  };
}

/** Smallest gap between distinct values; 1 when there is no gap to measure. */
function smallestStep(values: number[]): number {
  const sorted = [...new Set(values)].sort((a, b) => a - b);
  let step = Infinity;
  for (let index = 1; index < sorted.length; index += 1) {
    step = Math.min(step, (sorted[index] ?? 0) - (sorted[index - 1] ?? 0));
  }
  return Number.isFinite(step) && step > 0 ? step : 1;
}

/**
 * Grid cells from the canvas positions Catalog stored. The screen draws one cell per seat, so each
 * zone's pixel positions are divided by their smallest spacing; a zone where any seat has no
 * position keeps the row and column layout instead (absent from the result).
 */
function toCanvasCells(dtos: readonly SessionSeatDto[]): Map<string, { x: number; y: number }> {
  const byZone = new Map<string, SessionSeatDto[]>();
  for (const dto of dtos) byZone.set(dto.zoneId, [...(byZone.get(dto.zoneId) ?? []), dto]);

  const cells = new Map<string, { x: number; y: number }>();
  for (const seats of byZone.values()) {
    const xs: number[] = [];
    const ys: number[] = [];
    for (const seat of seats) {
      if (seat.x === null || seat.y === null) break;
      xs.push(seat.x);
      ys.push(seat.y);
    }
    if (xs.length !== seats.length) continue;
    const stepX = smallestStep(xs);
    const stepY = smallestStep(ys);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    seats.forEach((seat, index) => {
      cells.set(seat.seatId, {
        x: Math.round(((xs[index] ?? 0) - minX) / stepX),
        y: Math.round(((ys[index] ?? 0) - minY) / stepY),
      });
    });
  }
  return cells;
}

/**
 * Seats with grid positions: rows are the distinct row labels of the zone in natural order, and
 * a seat sits at its column number.
 */
export function toSeats(dtos: readonly SessionSeatDto[]): Seat[] {
  const canvasCells = toCanvasCells(dtos);
  const rowsOfZone = new Map<string, string[]>();
  for (const dto of dtos) {
    const rows = rowsOfZone.get(dto.zoneId) ?? [];
    const row = dto.rowLabel ?? "";
    if (!rows.includes(row)) rows.push(row);
    rowsOfZone.set(dto.zoneId, rows);
  }
  for (const rows of rowsOfZone.values()) rows.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const nextCol = new Map<string, number>();
  return dtos.map((dto) => {
    const row = dto.rowLabel ?? "";
    const rowKey = `${dto.zoneId}|${row}`;
    const fallbackCol = (nextCol.get(rowKey) ?? 0) + 1;
    nextCol.set(rowKey, fallbackCol);
    const col = dto.colNumber ?? fallbackCol;
    return {
      id: dto.seatId,
      zoneId: dto.zoneId,
      row,
      col,
      label: dto.label,
      x: canvasCells.get(dto.seatId)?.x ?? col - 1,
      y: canvasCells.get(dto.seatId)?.y ?? rowsOfZone.get(dto.zoneId)?.indexOf(row) ?? 0,
      canvas: dto.x === null || dto.y === null ? null : { x: dto.x, y: dto.y },
      isAvailable: dto.status === "AVAILABLE",
    };
  });
}

/**
 * Booking context localized for the UI. Seats of the session feed the seated availability (the
 * context leaves `availableQuantity` null for numbered ticket types).
 */
export function toSessionBookingFromContext(
  dto: BookingContextDto,
  seatDtos: readonly SessionSeatDto[],
  locale: AppLocale,
  clockOffsetMs: number,
): SessionBooking {
  const serverNow = Date.parse(dto.serverTime);
  const now = Number.isNaN(serverNow) ? Date.now() : serverNow;
  const seats = toSeats(seatDtos);

  const availableSeatsOfType = new Map<string, number>();
  for (const seat of seatDtos) {
    if (seat.status === "AVAILABLE") {
      availableSeatsOfType.set(seat.ticketTypeId, (availableSeatsOfType.get(seat.ticketTypeId) ?? 0) + 1);
    }
  }

  const apiZones = dto.session.seatMap?.zones;
  const zoneNameOf = new Map((apiZones ?? []).map((zone) => [zone.id, zone.name]));
  const classNameOf = (type: BookingContextTicketTypeDto) => toLocalizedText(type.name, locale);
  const ticketClasses: TicketClass[] = dto.ticketTypes.map((type) => {
    const discount = type.groupDiscounts[0];
    return {
      id: type.id,
      name: classNameOf(type),
      zoneNames: type.zoneIds.map((zoneId) => zoneNameOf.get(zoneId) ?? classNameOf(type)),
      zoneIds: type.zoneIds,
      seatType: type.seatType,
      maxPerOrder: type.maxPerOrder,
      saleStartAt: type.saleStartAt,
      saleEndAt: type.saleEndAt,
      listPrice: type.price,
      earlyBird: toEarlyBird(type.priceTiers, now),
      groupDiscount: discount && {
        minQuantity: discount.minQuantity,
        type: discount.discountType,
        value:
          discount.discountType === "PERCENTAGE" ? (discount.discountRateBp ?? 0) / 100 : (discount.discountAmount ?? 0),
      },
    };
  });

  const active = dto.account.activeReservation;
  return {
    event: {
      id: dto.event.id,
      slug: dto.event.slug,
      name: toLocalizedText(dto.event.name, locale),
      venueName: toLocalizedText(dto.event.venueName, locale),
      status: dto.event.status,
      isSalePaused: dto.event.salesPaused,
      maxTicketsPerAccount: dto.account.maxTicketsPerAccount,
    },
    session: {
      id: dto.session.id,
      startsAt: dto.session.startsAt,
      endsAt: dto.session.endsAt,
      status: dto.session.status,
      availability: "UNKNOWN",
    },
    ticketClasses,
    remainingByClass: Object.fromEntries(
      dto.ticketTypes.map((type) => [
        type.id,
        type.seatType === "GA" ? (type.availableQuantity ?? 0) : (availableSeatsOfType.get(type.id) ?? 0),
      ]),
    ),
    seatMap: buildSeatMap(dto.ticketTypes, ticketClasses, seats, apiZones),
    purchasedTicketCount: dto.account.purchasedTicketCount,
    activeReservation: active && { id: active.reservationId, sessionId: active.sessionId, expiresAt: active.expiresAt },
    clockOffsetMs,
  };
}

/** Hold from the reservation response; its `serverTime` is the gateway clock the countdown follows. */
export function toReservationFromResponse(dto: ReservationResponseDto): Reservation {
  const serverNow = Date.parse(dto.serverTime);
  return {
    id: dto.reservationId,
    sessionId: dto.sessionId,
    eventId: dto.eventId,
    expiresAt: dto.expiresAt,
    clockOffsetMs: Number.isNaN(serverNow) ? 0 : serverNow - Date.now(),
  };
}
