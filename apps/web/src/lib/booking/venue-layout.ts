import { getTemplateLayout, SEAT_PITCH, type PlacedZone } from "@/lib/seat-layout";
import type { Seat, SeatZone } from "@/types/booking";

export interface VenueLayout {
  width: number;
  height: number;
  zones: PlacedZone<SeatZone>[];
  /** Every seat with its position on the shared canvas. */
  seats: { seat: Seat; x: number; y: number }[];
}

/**
 * Places every zone of the venue on one canvas, exactly where the organizer drew it in the seat
 * template. A zone with a seat that has no stored position falls back to its row and column grid,
 * below the positioned zones. GA zones have no stored position, so they go below the seats.
 * @param zones every zone of the session seat map
 * @param seats seats of all seated zones
 */
export function layoutVenue(zones: readonly SeatZone[], seats: readonly Seat[]): VenueLayout {
  const unplacedZoneIds = new Set(seats.filter((seat) => seat.canvas === null).map((seat) => seat.zoneId));
  const placed: VenueLayout["seats"] = [];
  let bottom = 64;
  for (const seat of seats) {
    if (seat.canvas === null || unplacedZoneIds.has(seat.zoneId)) continue;
    placed.push({ seat, ...seat.canvas });
    bottom = Math.max(bottom, seat.canvas.y);
  }
  for (const zoneId of unplacedZoneIds) {
    const top = bottom + 108;
    for (const seat of seats) {
      if (seat.zoneId !== zoneId) continue;
      const y = top + seat.y * SEAT_PITCH;
      placed.push({ seat, x: 64 + seat.x * SEAT_PITCH, y });
      bottom = Math.max(bottom, y);
    }
  }

  const ordered = [...zones].sort((a, b) => Number(a.type === "GA") - Number(b.type === "GA"));
  const layout = getTemplateLayout({
    zones: ordered,
    seats: placed.map(({ seat, x, y }) => ({ zoneId: seat.zoneId, x, y })),
  });
  // The editor keeps room for the next zone below the last one; the buyer needs only the padding.
  const height = Math.max(0, ...layout.zones.map((zone) => zone.y + zone.height)) + 8;
  return { width: layout.width, height, zones: layout.zones, seats: placed };
}
