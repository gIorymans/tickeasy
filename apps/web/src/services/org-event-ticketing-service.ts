import { API_PATHS } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import type { DraftOffer, DraftTicketClass, DraftTicketing, DraftZone } from "@/lib/organization/event-ticketing";
import { loadOrgSeatTemplate } from "@/services/org-seat-template-service";
import type { LocalizedTextDto } from "@/types/catalog";
import { toEditableText, toTextBody } from "@/lib/i18n/localized-text";
import type { OrgGroupOfferDto, GroupOfferValues } from "@/types/org-promotions";

const JSON_HEADERS = { "Content-Type": "application/json" };
const BASIS_POINTS_PER_PERCENT = 100;

/** Gateway payload of `EventResponse.CustomZone`. */
export interface CustomZoneDto { id: string; name: string; color: string; capacity: number }

/** Gateway payload of `PriceTierResponse`. */
interface PriceTierDto { id: string; type: DraftOffer["type"]; price: number; startsAt: string | null; endsAt: string | null; quantity: number | null }

/** Gateway payload of `TicketTypeResponse`. */
interface TicketTypeDto {
  id: string;
  name: LocalizedTextDto;
  price: number;
  currency: "VND";
  totalQuantity: number;
  seatType: DraftTicketClass["seatType"];
  zones: string[];
  maxPerOrder: number;
  /** The event's sale window, copied by the catalog; null on a draft before step 4. */
  saleStartAt: string | null;
  saleEndAt: string | null;
  priceTiers: PriceTierDto[];
}

/** Gateway payload of `GroupDiscountResponse`; the field of the other discount type is null. */
interface GroupDiscountDto {
  id: string;
  ticketTypeId: string;
  minQuantity: number;
  discountType: GroupOfferValues["discount_type"];
  discountRateBp: number | null;
  discountAmount: number | null;
}

const eventPath = (eventId: string) => `${API_PATHS.orgEvents}/${encodeURIComponent(eventId)}`;
const typesPath = (eventId: string) => `${eventPath(eventId)}/ticket-types`;
const tiersPath = (eventId: string, ticketId: string) => `${typesPath(eventId)}/${encodeURIComponent(ticketId)}/price-tiers`;
const discountsPath = (eventId: string) => `${eventPath(eventId)}/group-discounts`;

function toOffer(tier: PriceTierDto): DraftOffer {
  return { id: tier.id, type: tier.type, price: tier.price, startsAt: tier.startsAt, endsAt: tier.endsAt, quantity: tier.quantity };
}

function toTicketClass(type: TicketTypeDto): DraftTicketClass {
  return { id: type.id, name: toEditableText(type.name), seatType: type.seatType, zones: type.zones, price: type.price, currency: type.currency, totalQuantity: type.totalQuantity, maxPerOrder: type.maxPerOrder, saleStartAt: type.saleStartAt, saleEndAt: type.saleEndAt, offers: type.priceTiers.map(toOffer) };
}

/**
 * Lists the ticket classes of an event, each with its automatic prices.
 * @throws ApiError when the request fails
 */
export async function fetchOrgTicketClasses(eventId: string, signal?: AbortSignal): Promise<DraftTicketClass[]> {
  const response = await apiRequest<TicketTypeDto[]>(typesPath(eventId), { signal });
  return response.data.map(toTicketClass);
}

const toCustomZone = (zone: CustomZoneDto): DraftZone => ({ id: zone.id, name: zone.name, color: zone.color, type: "GA", capacity: zone.capacity, seatCount: 0 });

/**
 * Reads step three of the creator: template zones, overridden and extended by the event's own zones.
 * @param seatMapTemplateId selected template, read for its zones
 * @throws ApiError when a request fails
 */
export async function fetchOrgEventTicketing(eventId: string, seatMapTemplateId: string | null, customZones: CustomZoneDto[]): Promise<DraftTicketing> {
  const [ticketClasses, template] = await Promise.all([
    fetchOrgTicketClasses(eventId),
    // The organization id only serves the browser mock; the gateway takes it from the access token.
    seatMapTemplateId ? loadOrgSeatTemplate("", seatMapTemplateId) : null,
  ]);
  const own = new Map(customZones.map((zone) => [zone.id, toCustomZone(zone)]));
  const templateZones = template?.data?.zones ?? [];
  const inherited = templateZones.map((zone) => own.get(zone.id) ?? zone);
  const added = customZones.filter((zone) => !templateZones.some((item) => item.id === zone.id)).map(toCustomZone);
  return { templateId: seatMapTemplateId, zones: [...inherited, ...added], ticketClasses };
}

/** The offer fields that apply to its type; the form keeps the other type's values while editing. */
function tierBody(offer: DraftOffer) {
  return offer.type === "TIME" ? { type: offer.type, price: offer.price, startsAt: offer.startsAt, endsAt: offer.endsAt } : { type: offer.type, price: offer.price, quantity: offer.quantity };
}

const sameInstant = (a: string | null, b: string | null) => a === b || (a !== null && b !== null && Date.parse(a) === Date.parse(b));

function isSameTier(offer: DraftOffer, tier: PriceTierDto): boolean {
  if (offer.type !== tier.type || offer.price !== tier.price) return false;
  return offer.type === "TIME" ? sameInstant(offer.startsAt, tier.startsAt) && sameInstant(offer.endsAt, tier.endsAt) : offer.quantity === tier.quantity;
}

function isSameType(item: DraftTicketClass, type: TicketTypeDto): boolean {
  return item.name.vi.trim() === (type.name.vi ?? "") && item.name.en.trim() === (type.name.en ?? "") && item.price === type.price && item.totalQuantity === type.totalQuantity && item.seatType === type.seatType
    && item.zones.length === type.zones.length && item.zones.every((zone) => type.zones.includes(zone));
}

const typeBody = (item: DraftTicketClass) => JSON.stringify({ name: toTextBody(item.name), price: item.price, totalQuantity: item.totalQuantity, seatType: item.seatType, zones: item.zones });

/** Mirrors the catalog check of a price tier against the ticket type that owns it. */
function tierFits(tier: Pick<DraftOffer, "type" | "price" | "startsAt" | "endsAt" | "quantity">, ticket: { price: number | null; totalQuantity: number | null; saleStartAt: string | null; saleEndAt: string | null }): boolean {
  if (tier.price === null || ticket.price === null || tier.price >= ticket.price) return false;
  if (tier.type === "QUANTITY") return tier.quantity !== null && ticket.totalQuantity !== null && tier.quantity <= ticket.totalQuantity;
  if (!tier.startsAt || !tier.endsAt || Date.parse(tier.endsAt) <= Date.parse(tier.startsAt)) return false;
  // The ticket type carries the event window, which a draft only gets at step 4.
  if (!ticket.saleStartAt || !ticket.saleEndAt) return true;
  return Date.parse(tier.startsAt) >= Date.parse(ticket.saleStartAt) && Date.parse(tier.endsAt) <= Date.parse(ticket.saleEndAt);
}

/**
 * Receives each id assigned by the server right away, so a retry after a partial failure does not
 * create the same record twice.
 */
export type TicketingIdListener = (update: (ticketing: DraftTicketing) => DraftTicketing) => void;

const renameClass = (localId: string, serverId: string) => (ticketing: DraftTicketing): DraftTicketing => ({
  ...ticketing, ticketClasses: ticketing.ticketClasses.map((item) => item.id === localId ? { ...item, id: serverId } : item),
});

const renameOffer = (ticketId: string, localId: string, serverId: string) => (ticketing: DraftTicketing): DraftTicketing => ({
  ...ticketing, ticketClasses: ticketing.ticketClasses.map((item) => item.id === ticketId ? { ...item, offers: item.offers.map((offer) => offer.id === localId ? { ...offer, id: serverId } : offer) } : item),
});

async function createTier(eventId: string, ticketId: string, offer: DraftOffer, onIds: TicketingIdListener): Promise<void> {
  const created = await apiRequest<PriceTierDto>(tiersPath(eventId, ticketId), { method: "POST", headers: JSON_HEADERS, body: JSON.stringify(tierBody(offer)) });
  onIds(renameOffer(ticketId, offer.id, created.data.id));
}

const patchTier = (eventId: string, ticketId: string, offer: DraftOffer) =>
  apiRequest<PriceTierDto>(`${tiersPath(eventId, ticketId)}/${encodeURIComponent(offer.id)}`, { method: "PATCH", headers: JSON_HEADERS, body: JSON.stringify(tierBody(offer)) });

const deleteTier = (eventId: string, ticketId: string, tierId: string) =>
  apiRequest<null>(`${tiersPath(eventId, ticketId)}/${encodeURIComponent(tierId)}`, { method: "DELETE" });

/**
 * The catalog checks tiers against their ticket type on every write, so a changed price or sale
 * window decides the order: a tier that the new ticket type would reject changes first, and one that
 * fits neither the old ticket with its new values nor the new ticket with its old ones is recreated.
 */
async function syncExistingClass(eventId: string, item: DraftTicketClass, stored: TicketTypeDto, onIds: TicketingIdListener): Promise<void> {
  for (const tier of stored.priceTiers) if (!item.offers.some((offer) => offer.id === tier.id)) await deleteTier(eventId, item.id, tier.id);
  const before: DraftOffer[] = []; const after: DraftOffer[] = []; const recreated: DraftOffer[] = [];
  for (const offer of item.offers) {
    const tier = stored.priceTiers.find((entry) => entry.id === offer.id);
    if (!tier) recreated.push(offer);
    else if (isSameTier(offer, tier) && tierFits(tier, item)) continue;
    else if (tierFits(tier, item)) after.push(offer);
    else if (tierFits(offer, stored)) before.push(offer);
    else { await deleteTier(eventId, item.id, tier.id); recreated.push(offer); }
  }
  for (const offer of before) await patchTier(eventId, item.id, offer);
  if (!isSameType(item, stored)) await apiRequest<TicketTypeDto>(`${typesPath(eventId)}/${encodeURIComponent(item.id)}`, { method: "PATCH", headers: JSON_HEADERS, body: typeBody(item) });
  for (const offer of after) await patchTier(eventId, item.id, offer);
  for (const offer of recreated) await createTier(eventId, item.id, offer, onIds);
}

/** Saves the seat-map choice and the zones the template does not define the same way. */
async function syncZones(eventId: string, ticketing: DraftTicketing): Promise<void> {
  const { templateId, zones } = ticketing;
  if (templateId) await apiRequest<unknown>(`${eventPath(eventId)}/seat-map`, { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify({ seatMapId: templateId }) });
  else await apiRequest<unknown>(`${eventPath(eventId)}/seat-map`, { method: "DELETE" });
  const template = templateId ? (await loadOrgSeatTemplate("", templateId)).data : null;
  const own = zones.filter((zone) => {
    if (zone.type !== "GA") return false;
    const inherited = template?.zones.find((item) => item.id === zone.id);
    return !inherited || inherited.name !== zone.name.trim() || inherited.capacity !== zone.capacity || inherited.color !== zone.color;
  });
  await apiRequest<CustomZoneDto[]>(`${eventPath(eventId)}/custom-zones`, { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify({ zones: own.map((zone) => ({ id: zone.id, name: zone.name, color: zone.color, capacity: zone.capacity })) }) });
}

/**
 * Makes the server match step three of the creator, one request at a time. Zones go first because
 * the catalog validates ticket classes against them. Writes are not retried: POST is not idempotent.
 * @param onIds receives the ids the server assigned to newly created records
 * @throws ApiError on the first rejected request; earlier writes stay and a retry continues from them
 */
export async function syncOrgEventTicketing(eventId: string, ticketing: DraftTicketing, onIds: TicketingIdListener): Promise<void> {
  await syncZones(eventId, ticketing);
  const stored = (await apiRequest<TicketTypeDto[]>(typesPath(eventId))).data;
  for (const type of stored) {
    if (!ticketing.ticketClasses.some((item) => item.id === type.id)) await apiRequest<null>(`${typesPath(eventId)}/${encodeURIComponent(type.id)}`, { method: "DELETE" });
  }
  for (const item of ticketing.ticketClasses) {
    const current = stored.find((type) => type.id === item.id);
    if (current) { await syncExistingClass(eventId, item, current, onIds); continue; }
    const created = await apiRequest<TicketTypeDto>(typesPath(eventId), { method: "POST", headers: JSON_HEADERS, body: typeBody(item) });
    onIds(renameClass(item.id, created.data.id));
    for (const offer of item.offers) await createTier(eventId, created.data.id, offer, onIds);
  }
}

function toGroupOffer(discount: GroupDiscountDto): OrgGroupOfferDto {
  return {
    id: discount.id, ticket_class_id: discount.ticketTypeId, minimum_quantity: discount.minQuantity, discount_type: discount.discountType,
    discount_value: discount.discountType === "PERCENTAGE" ? (discount.discountRateBp ?? 0) / BASIS_POINTS_PER_PERCENT : discount.discountAmount,
  };
}

/**
 * Lists the group discounts of all ticket classes of an event.
 * @throws ApiError when the request fails
 */
export async function fetchOrgGroupOffers(eventId: string, signal?: AbortSignal): Promise<OrgGroupOfferDto[]> {
  const response = await apiRequest<GroupDiscountDto[]>(discountsPath(eventId), { signal });
  return response.data.map(toGroupOffer);
}

/**
 * Creates a group discount, or updates the one with `id`. The form enters a rate in whole percent.
 * @throws ApiError `CATALOG_GROUP_DISCOUNT_CONFLICT` when the ticket class already has a group discount
 */
export async function saveOrgGroupOfferToCatalog(eventId: string, id: string | null, values: GroupOfferValues): Promise<void> {
  const discount = values.discount_type === "PERCENTAGE"
    ? { discountRateBp: (values.discount_value ?? 0) * BASIS_POINTS_PER_PERCENT }
    : { discountAmount: values.discount_value };
  const body = JSON.stringify({ ticketTypeId: values.ticket_class_id, minQuantity: values.minimum_quantity, discountType: values.discount_type, ...discount });
  await apiRequest<GroupDiscountDto>(id ? `${discountsPath(eventId)}/${encodeURIComponent(id)}` : discountsPath(eventId), { method: id ? "PATCH" : "POST", headers: JSON_HEADERS, body });
}
