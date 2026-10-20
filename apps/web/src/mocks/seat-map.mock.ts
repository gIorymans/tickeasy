import type { EventDetailDto } from "@/types/event-detail";
import type { MapRectDto, SeatDto, SeatMapDto, SeatMapZoneDto, ZoneType } from "@/types/booking";

// Seat maps for the mock events, derived from the zones their ticket classes reference so the
// booking screen sells exactly the classes shown on the event page. Every session gets its own
// copy (event-management-business 2.2): seat ids include the session id.

interface ZoneLayout {
  rows: number;
  seatsPerRow: number;
  /** Seat number after which the row has an aisle; null for a row without aisle. */
  aisleAfter: number | null;
  color: string;
}

// Colours from the organizer zone presets (ORGANIZATION_DESIGN.md), plus one light custom colour
// (ZONE_BOX) below 3:1 on white, which the buyer map outlines.
const ZONE_LAYOUTS: Record<string, ZoneLayout> = {
  ZONE_STALLS_FRONT: { rows: 8, seatsPerRow: 16, aisleAfter: 8, color: "#7A3FC4" },
  ZONE_BOX: { rows: 2, seatsPerRow: 6, aisleAfter: null, color: "#F2C6DE" },
  ZONE_STALLS_REAR: { rows: 10, seatsPerRow: 20, aisleAfter: 10, color: "#1F7A8C" },
  ZONE_BALCONY: { rows: 6, seatsPerRow: 18, aisleAfter: 9, color: "#8A6D1F" },
  ZONE_DIAMOND: { rows: 4, seatsPerRow: 10, aisleAfter: 5, color: "#B8327A" },
  ZONE_VIP: { rows: 6, seatsPerRow: 12, aisleAfter: 6, color: "#2E6BD6" },
  ZONE_STAND_A: { rows: 8, seatsPerRow: 18, aisleAfter: 9, color: "#2E7D32" },
};

const DEFAULT_LAYOUT: ZoneLayout = { rows: 8, seatsPerRow: 14, aisleAfter: 7, color: "#2E6BD6" };

const GA_COLORS = ["#C2410C", "#2E7D32", "#1F7A8C"];

const ROW_NAMES = "ABCDEFGHIJKLMNOP";

const MAP_WIDTH = 600;
const MAP_MARGIN = 24;
const ZONE_GAP = 20;
const ZONE_HEIGHT = 140;
const ZONES_TOP = 96;
const STAGE: MapRectDto = { x: 150, y: 20, width: 300, height: 48 };

/** Share of seats sold before the buyer arrives, in percent. */
const SOLD_PERCENT = 22;

/** FNV-1a, so the "sold" pattern is the same on every load. */
export function mockHash(value: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

interface ZoneRef {
  id: string;
  name: string;
  type: ZoneType;
}

/** Zones referenced by the event's ticket classes, seated zones first. */
function listZones(event: EventDetailDto): ZoneRef[] {
  const zones = new Map<string, ZoneRef>();
  for (const ticketClass of event.ticket_classes) {
    for (const zone of ticketClass.zones) {
      if (!zones.has(zone.id)) {
        zones.set(zone.id, {
          id: zone.id,
          name: zone.name,
          type: ticketClass.seat_type === "NUMBERED" ? "SEATED" : "GA",
        });
      }
    }
  }
  return [...zones.values()].sort((a, b) => Number(a.type === "GA") - Number(b.type === "GA"));
}

/** True when the event sells numbered seats, so it has a seat map. */
export function hasMockSeatMap(event: EventDetailDto): boolean {
  return event.ticket_classes.some((ticketClass) => ticketClass.seat_type === "NUMBERED");
}

function layoutOf(zoneId: string): ZoneLayout {
  return ZONE_LAYOUTS[zoneId] ?? DEFAULT_LAYOUT;
}

/**
 * Seat map of a session, without availability (`available_count` is filled by the caller).
 * @returns null for GA-only events
 */
export function buildMockSeatMap(
  event: EventDetailDto,
  sessionId: string,
): Omit<SeatMapDto, "zones"> & { zones: Omit<SeatMapZoneDto, "available_count">[] } | null {
  if (!hasMockSeatMap(event)) return null;
  const zones = listZones(event);
  const columns = zones.length === 1 ? 1 : 2;
  const zoneWidth = (MAP_WIDTH - 2 * MAP_MARGIN - (columns - 1) * ZONE_GAP) / columns;
  const rows = Math.ceil(zones.length / columns);
  let gaIndex = 0;

  return {
    id: `${sessionId}-map`,
    name: "Sơ đồ chính",
    width: MAP_WIDTH,
    height: ZONES_TOP + rows * ZONE_HEIGHT + (rows - 1) * ZONE_GAP + MAP_MARGIN,
    stage: STAGE,
    zones: zones.map((zone, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const color = zone.type === "GA" ? (GA_COLORS[gaIndex++ % GA_COLORS.length] ?? DEFAULT_LAYOUT.color) : layoutOf(zone.id).color;
      return {
        id: zone.id,
        name: zone.name,
        color,
        type: zone.type,
        capacity: zone.type === "GA" ? 300 : null,
        shape: {
          x: MAP_MARGIN + column * (zoneWidth + ZONE_GAP),
          y: ZONES_TOP + row * (ZONE_HEIGHT + ZONE_GAP),
          width: zoneWidth,
          height: ZONE_HEIGHT,
        },
      };
    }),
  };
}

/** Seat id shared by the seats mock and the reservation mock. */
export function mockSeatId(sessionId: string, zoneId: string, label: string): string {
  return `${sessionId}:${zoneId}:${label}`;
}

/**
 * Seats sold before the buyer arrives. Row F always has F4 and F7 sold with F5 and F6 free, so
 * picking F6 alone leaves F5 as a single empty seat (orphan seat check).
 */
function isPresold(seatId: string, row: string, col: number): boolean {
  if (row === "F") return col === 4 || col === 7;
  return mockHash(seatId) % 100 < SOLD_PERCENT;
}

/** Every seat of a seated zone with its sold state, before holds are applied. */
export function buildMockZoneSeats(sessionId: string, zoneId: string): SeatDto[] {
  const layout = layoutOf(zoneId);
  const seats: SeatDto[] = [];
  for (let rowIndex = 0; rowIndex < layout.rows; rowIndex += 1) {
    const row = ROW_NAMES[rowIndex] ?? `R${rowIndex + 1}`;
    for (let col = 1; col <= layout.seatsPerRow; col += 1) {
      const label = `${row}${col}`;
      const id = mockSeatId(sessionId, zoneId, label);
      const aisleShift = layout.aisleAfter !== null && col > layout.aisleAfter ? 1 : 0;
      seats.push({
        id,
        zone_id: zoneId,
        row,
        col,
        label,
        x: col - 1 + aisleShift,
        y: rowIndex,
        status: isPresold(id, row, col) ? "UNAVAILABLE" : "AVAILABLE",
      });
    }
  }
  return seats;
}
