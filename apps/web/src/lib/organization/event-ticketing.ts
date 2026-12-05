import { z } from "zod";
import { unallocatedTicketClasses } from "./zone-allocation";

const timestamp = z.iso.datetime().nullable();
export const draftZoneSchema = z.object({
  id: z.string(), name: z.string(), color: z.string(), type: z.enum(["SEATED", "GA"]),
  capacity: z.number().nullable(), seatCount: z.number(),
});
const offerSchema = z.object({
  id: z.string(), type: z.enum(["TIME", "QUANTITY"]), price: z.number().nullable(),
  startsAt: timestamp, endsAt: timestamp, quantity: z.number().nullable(),
});
export const draftTicketClassSchema = z.object({
  id: z.string(), name: z.object({ vi: z.string(), en: z.string() }),
  seatType: z.enum(["NUMBERED", "GA"]), zones: z.array(z.string()),
  price: z.number().nullable(), currency: z.literal("VND"), totalQuantity: z.number().nullable(),
  maxPerOrder: z.number().nullable(), saleStartAt: timestamp, saleEndAt: timestamp,
  offers: z.array(offerSchema),
});
export const ticketingSchema = z.object({
  templateId: z.string().nullable(), zones: z.array(draftZoneSchema), ticketClasses: z.array(draftTicketClassSchema),
});
export type DraftZone = z.infer<typeof draftZoneSchema>;
export type DraftTicketClass = z.infer<typeof draftTicketClassSchema>;
export type DraftOffer = z.infer<typeof offerSchema>;
export type DraftTicketing = z.infer<typeof ticketingSchema>;
export type TicketingIssueKey = "required" | "integer" | "priceInvalid" | "quantityInvalid" | "zoneInvalid" | "zoneCapacity" | "offerPriceInvalid" | "offerQuantity" | "offerTime" | "capacityExceeded";
export type TicketingIssue = { field: string; key: TicketingIssueKey };

/** Empty configuration; inventory is always per performance, never multiplied by session count. */
export function emptyTicketing(): DraftTicketing { return { templateId: null, zones: [], ticketClasses: [] }; }

/** A new incomplete ticket class can be saved before all required fields have been entered. */
export function newTicketClass(): DraftTicketClass {
  return { id: crypto.randomUUID(), name: { vi: "", en: "" }, seatType: "GA", zones: [], price: null, currency: "VND", totalQuantity: null, maxPerOrder: null, saleStartAt: null, saleEndAt: null, offers: [] };
}

/** Ticket total of a class: the capacity of its zones, so the organizer never types it. 0 without a zone. */
export function zoneQuantity(zones: DraftZone[], item: DraftTicketClass): number {
  return zones.filter((zone) => item.zones.includes(zone.id)).reduce((sum, zone) => sum + (zone.type === "GA" ? zone.capacity ?? 0 : zone.seatCount), 0);
}

/**
 * Sets every class total from its zones. A zone sells through one class only, since its capacity
 * cannot be split without a typed total; an older draft that shared a zone keeps it on the first class.
 */
export function withDerivedQuantities(value: DraftTicketing): DraftTicketing {
  let changed = false;
  const claimed = new Set<string>();
  const ticketClasses = value.ticketClasses.map((item) => {
    const zones = item.zones.filter((id) => !claimed.has(id));
    zones.forEach((id) => claimed.add(id));
    const totalQuantity = zoneQuantity(value.zones, { ...item, zones });
    if (zones.length === item.zones.length && totalQuantity === item.totalQuantity) return item;
    changed = true;
    return { ...item, zones, totalQuantity };
  });
  return changed ? { ...value, ticketClasses } : value;
}

/** Ticket types the zones can serve; both while the map has no zone yet. */
export function availableSeatTypes(zones: DraftZone[]): DraftTicketClass["seatType"][] {
  const types: DraftTicketClass["seatType"][] = [];
  if (zones.some((zone) => zone.type === "SEATED")) types.push("NUMBERED");
  if (zones.some((zone) => zone.type === "GA")) types.push("GA");
  return types.length ? types : ["NUMBERED", "GA"];
}

/** Moves classes off a ticket type the map has no zone for, since no quantity could ever be valid there. */
export function withAvailableSeatTypes(value: DraftTicketing): DraftTicketing {
  const types = availableSeatTypes(value.zones);
  if (value.ticketClasses.every((item) => types.includes(item.seatType))) return value;
  return { ...value, ticketClasses: value.ticketClasses.map((item) => types.includes(item.seatType) ? item : { ...item, seatType: types[0], zones: [] }) };
}

/** Positive safe integers only; draft fields may remain null while being edited. */
export function isPositiveInteger(value: number | null): value is number { return value !== null && Number.isSafeInteger(value) && value > 0; }

/** Capacity and issued inventory describe one performance. */
export function ticketingSummary(value: DraftTicketing) {
  const seats = value.zones.filter((zone) => zone.type === "SEATED").reduce((sum, zone) => sum + zone.seatCount, 0);
  const general = value.zones.filter((zone) => zone.type === "GA").reduce((sum, zone) => sum + (zone.capacity ?? 0), 0);
  return { zones: value.zones.length, seats, general, capacity: seats + general, issued: value.ticketClasses.reduce((sum, item) => sum + (item.totalQuantity ?? 0), 0) };
}

/**
 * Validate dependent fields, shared zone inventory and automatic offers. Ticket classes have no sale
 * window of their own: the whole event opens and closes at once, so time-based offers are checked
 * against the event window once it is set (step 4).
 */
export function getTicketingIssues(value: DraftTicketing, maxCapacity: number | null, saleStartAt: string | null, saleEndAt: string | null): TicketingIssue[] {
  const issues: TicketingIssue[] = [];
  const add = (field: string, key: TicketingIssueKey) => issues.push({ field, key });
  // The venue capacity is optional: when it is empty the zones are the only ceiling.
  if (!value.zones.length) add("zones", "required");
  if (!value.ticketClasses.length) add("ticketClasses", "required");
  value.zones.forEach((zone, index) => {
    if (!zone.name.trim()) add(`zones.${index}.name`, "required");
    if (!isPositiveInteger(zone.type === "GA" ? zone.capacity : zone.seatCount)) add(`zones.${index}.capacity`, "integer");
  });
  const summary = ticketingSummary(value);
  if (maxCapacity !== null && (summary.capacity > maxCapacity || summary.issued > maxCapacity)) add("capacity", "capacityExceeded");
  if (!Number.isSafeInteger(summary.capacity) || !Number.isSafeInteger(summary.issued)) add("capacity", "integer");
  value.ticketClasses.forEach((item, index) => {
    const path = `ticketClasses.${index}`;
    // The name is written in the event's content language; its translation is optional.
    if (!item.name.vi.trim() && !item.name.en.trim()) add(`${path}.name`, "required");
    if (item.price === null || !Number.isSafeInteger(item.price) || item.price < 0) add(`${path}.price`, "priceInvalid");
    // Without a zone the total is 0 and the missing zone is already reported.
    if (item.zones.length && !isPositiveInteger(item.totalQuantity)) add(`${path}.totalQuantity`, "quantityInvalid");
    const zones = value.zones.filter((zone) => item.zones.includes(zone.id));
    if (!zones.length || zones.length !== item.zones.length || zones.some((zone) => zone.type !== (item.seatType === "NUMBERED" ? "SEATED" : "GA"))) add(`${path}.zones`, "zoneInvalid");
    const available = zones.reduce((sum, zone) => sum + (zone.type === "GA" ? zone.capacity ?? 0 : zone.seatCount), 0);
    if (item.totalQuantity !== null && item.totalQuantity > available) add(`${path}.totalQuantity`, "zoneCapacity");
    item.offers.forEach((offer, offerIndex) => {
      const offerPath = `${path}.offers.${offerIndex}`;
      if (offer.price === null || !Number.isSafeInteger(offer.price) || offer.price < 0 || item.price === null || offer.price >= item.price) add(`${offerPath}.price`, "offerPriceInvalid");
      if (offer.type === "QUANTITY" && (!isPositiveInteger(offer.quantity) || item.totalQuantity === null || offer.quantity > item.totalQuantity)) add(`${offerPath}.quantity`, "offerQuantity");
      if (offer.type === "TIME" && (!offer.startsAt || !offer.endsAt || Date.parse(offer.endsAt) <= Date.parse(offer.startsAt) || (saleStartAt !== null && Date.parse(offer.startsAt) < Date.parse(saleStartAt)) || (saleEndAt !== null && Date.parse(offer.endsAt) > Date.parse(saleEndAt)))) add(`${offerPath}.endsAt`, "offerTime");
    });
  });
  unallocatedTicketClasses(value.ticketClasses, value.zones).forEach((index) => {
    const field = `ticketClasses.${index}.totalQuantity`;
    if (!issues.some((issue) => issue.field === field && issue.key === "zoneCapacity")) add(field, "zoneCapacity");
  });
  return issues;
}
