// Geometry of a seat map canvas, shared by the organizer template editor and the buyer seat map so
// both draw the same venue in one frame.

export const SEAT_SIZE = 28;
export const SEAT_PITCH = 36;
export const GA_ZONE_WIDTH = 256;
/** Stage strip at the top of every canvas. */
export const STAGE_RECT = { x: 48, y: 24, width: 544, height: 40 };

export type ZoneOrigins = Record<string, { x: number; y: number }>;
export interface LayoutSeat { zoneId: string; x: number; y: number }
export type PlacedZone<Z> = Z & { x: number; y: number; width: number; height: number };

/** Bounding boxes keep zone headings distinct from individual seat controls. */
export function getTemplateLayout<Z extends { id: string }>(document: { zones: readonly Z[]; seats: readonly LayoutSeat[] }, origins: ZoneOrigins = {}) {
  let nextY = 96;
  const zones = document.zones.map((zone): PlacedZone<Z> => {
    const seats = document.seats.filter((seat) => seat.zoneId === zone.id);
    const x = seats.length ? Math.min(...seats.map((seat) => seat.x)) - 16 : origins[zone.id]?.x ?? 48;
    const y = seats.length ? Math.min(...seats.map((seat) => seat.y)) - 40 : origins[zone.id]?.y ?? nextY;
    const width = seats.length ? Math.max(...seats.map((seat) => seat.x)) - x + SEAT_SIZE + 16 : GA_ZONE_WIDTH;
    const height = seats.length ? Math.max(...seats.map((seat) => seat.y)) - y + SEAT_SIZE + 16 : 112;
    nextY = Math.max(nextY, y + height + 64);
    return { ...zone, x, y, width, height };
  });
  return { zones, width: Math.max(640, ...zones.map((zone) => zone.x + zone.width + 32)), height: Math.max(400, nextY) };
}
