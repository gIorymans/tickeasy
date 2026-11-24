import { z } from "zod";
import { draftZoneSchema } from "./event-ticketing";

export const templateSeatSchema = z.object({ id: z.string(), zoneId: z.string(), row: z.string(), col: z.number(), label: z.string(), x: z.number(), y: z.number() });
export const orgSeatTemplateSchema = z.object({
  id: z.string(), name: z.string(), zones: z.array(draftZoneSchema),
  seats: z.array(templateSeatSchema).optional(), isLocked: z.boolean().default(false), usedByEventCount: z.number().default(0),
});
export type TemplateSeat = z.infer<typeof templateSeatSchema>;
export type OrgSeatTemplate = z.infer<typeof orgSeatTemplateSchema>;
export type SeatTemplateDocument = OrgSeatTemplate & { seats: TemplateSeat[] };
export type SeatNumbering = "SEQUENTIAL" | "ODD" | "EVEN";
export const SEAT_SIZE = 28;
export const SEAT_PITCH = 36;
export const GA_ZONE_WIDTH = 256;
export const ZONE_COLORS = ["#7A3FC4", "#1F7A8C", "#C2410C", "#2E6BD6", "#2E7D32", "#B8327A"];
/** Accept complete six-digit colors; partial input remains editable but cannot be saved. */
export const isHexColor = (color: string) => /^#[\da-f]{6}$/i.test(color);

/** Resolve legacy preset references without relying on browser-computed styles. */
export function resolveZoneColor(color: string): string {
  const preset = /^var\(--color-zone-preset-(\d)\)$/.exec(color);
  return preset ? ZONE_COLORS[Number(preset[1]) - 1] ?? color : color;
}

/** Generate labels and coordinates; labels continue after existing rows in the zone. */
export function createSeatRows(zoneId: string, rows: number, columns: number, numbering: SeatNumbering, rowOffset = 0, yOffset = 0, xOffset = 48): TemplateSeat[] {
  return Array.from({ length: rows * columns }, (_, index) => {
    const rowIndex = Math.floor(index / columns) + rowOffset;
    const row = rowLabel(rowIndex);
    const col = numbering === "SEQUENTIAL" ? index % columns + 1 : (index % columns) * 2 + (numbering === "ODD" ? 1 : 2);
    return { id: `${zoneId}-${row}-${col}`, zoneId, row, col, label: `${row}${col}`, x: xOffset + (index % columns) * SEAT_PITCH, y: yOffset + Math.floor(index / columns) * SEAT_PITCH };
  });
}

function rowLabel(index: number): string {
  let label = "";
  for (let value = index + 1; value > 0; value = Math.floor((value - 1) / 26)) label = String.fromCharCode(65 + (value - 1) % 26) + label;
  return label;
}

/** Upgrade old browser-local snapshots to editable seats while keeping exact inventory counts. */
export function normalizeSeatTemplate(template: OrgSeatTemplate): SeatTemplateDocument {
  const zones = template.zones.map((zone) => ({ ...zone, color: resolveZoneColor(zone.color) }));
  if (template.seats) return { ...template, zones, seats: template.seats };
  let nextY = 128;
  const seats = zones.flatMap((zone) => {
    if (zone.type !== "SEATED") { nextY += 160; return []; }
    const generated = createSeatRows(zone.id, Math.ceil(zone.seatCount / 16), 16, "SEQUENTIAL", 0, nextY).slice(0, zone.seatCount);
    nextY += Math.ceil(zone.seatCount / 16) * SEAT_PITCH + 96;
    return generated;
  });
  return { ...template, zones, seats };
}

/** Refresh the seated read-model count after every seat mutation. */
export function recountSeats(document: SeatTemplateDocument): SeatTemplateDocument {
  return { ...document, zones: document.zones.map((zone) => ({ ...zone, seatCount: zone.type === "SEATED" ? document.seats.filter((seat) => seat.zoneId === zone.id).length : 0, capacity: zone.type === "GA" ? zone.capacity : null })) };
}

/** Only failing rules are reported, so the UI can show just the problems that exist. */
export type TemplateIssue = "name" | "noZones" | "zoneName" | "noSeats" | "labels" | "capacity";
export function getTemplateIssues(document: SeatTemplateDocument): TemplateIssue[] {
  const issues = new Set<TemplateIssue>();
  if (!document.name.trim()) issues.add("name");
  if (!document.zones.length) issues.add("noZones");
  for (const zone of document.zones) {
    const seats = document.seats.filter((seat) => seat.zoneId === zone.id);
    if (!zone.name.trim()) issues.add("zoneName");
    if (zone.type === "GA") { if (zone.capacity === null || !Number.isSafeInteger(zone.capacity) || zone.capacity < 1) issues.add("capacity"); continue; }
    if (!seats.length) issues.add("noSeats");
    else if (seats.some((seat) => !seat.label.trim()) || new Set(seats.map((seat) => seat.label.trim())).size !== seats.length) issues.add("labels");
  }
  return [...issues];
}

/** Every saved zone has a valid name, color and positive inventory, with unique seat labels. */
export function validateSeatTemplate(document: SeatTemplateDocument): boolean {
  return Boolean(document.name.trim() && document.zones.length && document.zones.every((zone) => {
    const seats = document.seats.filter((seat) => seat.zoneId === zone.id);
    return zone.name.trim() && isHexColor(zone.color) && (zone.type === "GA" ? zone.capacity !== null && Number.isSafeInteger(zone.capacity) && zone.capacity > 0 : seats.length > 0 && seats.every((seat) => seat.label.trim()) && new Set(seats.map((seat) => seat.label.trim())).size === seats.length);
  }));
}

/** Contrast warning compares custom color against the buyer surface and unavailable-seat token. */
export function hasLowZoneContrast(color: string): boolean {
  if (!isHexColor(color)) return false;
  const luminance = (hex: string) => {
    const values = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255).map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
  };
  const value = luminance(color);
  return ["#FFFFFF", "#CDD0D6"].some((background) => { const other = luminance(background); return (Math.max(value, other) + 0.05) / (Math.min(value, other) + 0.05) < 3; });
}

/** Inventory totals refer to one template and never multiply by event usage. */
export function seatTemplateSummary(template: OrgSeatTemplate) {
  return { zones: template.zones.length, seats: template.zones.reduce((total, zone) => total + zone.seatCount, 0), general: template.zones.reduce((total, zone) => total + (zone.type === "GA" ? zone.capacity ?? 0 : 0), 0) };
}

/** Bounding boxes keep zone headings distinct from individual seat controls. */
export type ZoneOrigins = Record<string, { x: number; y: number }>;
export function getTemplateLayout(document: SeatTemplateDocument, origins: ZoneOrigins = {}) {
  let nextY = 96;
  const zones = document.zones.map((zone) => {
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
