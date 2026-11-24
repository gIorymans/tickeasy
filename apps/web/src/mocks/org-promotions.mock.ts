import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import { groupOfferIssues, voucherIssues, voucherStatus } from "@/lib/organization/promotions";
import type { ApiResponse } from "@/lib/api/types";
import type { GroupOfferValues, OrgPromotionsDto, OrgVoucherDto, VoucherValues } from "@/types/org-promotions";
import type { DraftTicketClass } from "@/lib/organization/event-ticketing";
import { mockGetOrgEventOverview } from "./org-event-overview.mock";
import { readMockCookie } from "./mock-utils";
import { mockGetOrgEvent } from "./org-workspace.mock";

/** Browser scenarios: empty, loading, error, save-error via tickeasy_mock_promotions. */
export const MOCK_PROMOTIONS_COOKIE = "tickeasy_mock_promotions";
const STORAGE_KEY = "tickeasy.org-promotions.v1";
type Stored = Pick<OrgPromotionsDto, "vouchers" | "group_offers">;

function records(): Record<string, Stored> {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, Stored>; }
  catch { throw new ApiError("BOOKING_PROMOTIONS_STORAGE", "Cannot read promotion storage", 503); }
}

function persist(eventId: string, data: Stored) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...records(), [eventId]: data })); }
  catch { throw new ApiError("BOOKING_PROMOTIONS_STORAGE", "Cannot save promotion storage", 503); }
}

function seed(eventId: string): Stored {
  const now = Date.now(); const day = 86_400_000;
  const voucher = (index: number, patch: Partial<OrgVoucherDto>): OrgVoucherDto => ({ id: `voucher-${index}`, event_id: eventId, sponsor_type: "ORGANIZER", currency: "VND", code: `TRINH${index}0${eventId.endsWith("0101") ? "" : eventId.slice(-4)}`, discount_type: "PERCENTAGE", discount_value: 10, max_discount_amount: 150_000, valid_from: new Date(now - 7 * day).toISOString(), valid_until: new Date(now + 14 * day).toISOString(), max_usage: 200, used_count: 0, per_account_limit: 1, minimum_order_amount: 300_000, scope: "EVENT", ticket_class_ids: [], exclude_automatic_offers: false, publication: "PUBLISHED", is_active: true, ...patch });
  return { vouchers: [voucher(1, { used_count: 78 }), voucher(2, { discount_type: "FIXED_AMOUNT", discount_value: 50_000, max_discount_amount: null, scope: "TICKET_CLASSES", ticket_class_ids: ["class-vip", "class-premium"], used_count: 12, is_active: false }), voucher(3, { publication: "DRAFT", is_active: false }), voucher(4, { used_count: 100, max_usage: 100 }), voucher(5, { valid_until: new Date(now - day).toISOString(), used_count: 46 })], group_offers: [] };
}

/** Vouchers saved in this browser, for events that exist only on the real catalog. */
export function mockListVouchers(eventId: string): OrgVoucherDto[] { return records()[eventId]?.vouchers ?? []; }

/** Ticket classes of the overview fixture, in the shape the promotion forms read. */
function mockTicketClasses(eventId: string): DraftTicketClass[] {
  const overview = mockGetOrgEventOverview(eventId).data;
  return overview.ticket_classes.map((ticket) => ({
    id: ticket.id, name: ticket.name, seatType: ticket.id === "class-standing" ? "GA" : "NUMBERED", zones: [ticket.id === "class-standing" ? "approved-ga" : "approved-seated"],
    price: ticket.price, currency: "VND", totalQuantity: overview.inventory.find((row) => row.ticket_class_id === ticket.id)?.total_quantity ?? 0, maxPerOrder: 4,
    saleStartAt: overview.sales_open_at, saleEndAt: null, offers: [],
  }));
}

/** Authorized response joins approved ticket classes, including their persisted automatic prices. */
export function mockGetPromotions(eventId: string): ApiResponse<OrgPromotionsDto> {
  const event = mockGetOrgEvent(eventId).data;
  const scenario = readMockCookie(MOCK_PROMOTIONS_COOKIE);
  if (scenario === "error") throw new ApiError("BOOKING_PROMOTIONS_UNAVAILABLE", "Cannot load promotions", 503);
  const stored = records()[eventId] ?? (scenario === "empty" || event.status === "DRAFT" ? { vouchers: [], group_offers: [] } : seed(eventId));
  return { data: { ...stored, ticket_classes: mockTicketClasses(eventId), fee_rate_bp: event.fee_rate_bp }, meta: {} };
}

function writable(eventId: string) {
  const event = mockGetOrgEvent(eventId).data;
  if (["CANCELLED", "COMPLETED"].includes(event.status)) throw new ApiError("BOOKING_PROMOTIONS_READ_ONLY", "Event is read-only", 409);
  if (readMockCookie(MOCK_PROMOTIONS_COOKIE) === "save-error") throw new ApiError("BOOKING_PROMOTIONS_UNAVAILABLE", "Cannot save promotion", 503);
  return event;
}

/** Uniqueness, role, time, usage and event state are checked again when saving. */
export function mockSaveVoucher(eventId: string, id: string | null, values: VoucherValues, publish: boolean): ApiResponse<OrgVoucherDto> {
  const event = writable(eventId);
  const data = mockGetPromotions(eventId).data;
  const previous = id ? data.vouchers.find((item) => item.id === id) : null;
  if (id && !previous) throw new ApiError("BOOKING_PROMOTION_NOT_FOUND", "Voucher no longer exists", 404);
  if (Object.keys(voucherIssues(values, data.ticket_classes.map((item) => item.id), previous?.used_count)).length) throw new ApiError("BOOKING_PROMOTION_INVALID", "Check voucher conditions", 422);
  if (publish && (event.is_sale_paused || event.status === "CANCELLED")) throw new ApiError("BOOKING_PROMOTIONS_PAUSED", "Sales are paused", 409);
  const code = values.code.trim();
  const all = [...data.vouchers, ...Object.entries(records()).filter(([key]) => key !== eventId).flatMap(([, record]) => record.vouchers)];
  if (all.some((item) => (item.event_id !== eventId || item.id !== id) && item.code.toLocaleUpperCase() === code.toLocaleUpperCase())) throw new ApiError(API_ERROR_CODES.orgVoucherCodeTaken, "Voucher code already exists", 409);
  const saved: OrgVoucherDto = { ...values, code, ticket_class_ids: values.scope === "EVENT" ? [] : values.ticket_class_ids, max_discount_amount: values.discount_type === "PERCENTAGE" ? values.max_discount_amount : null, id: id ?? crypto.randomUUID(), event_id: eventId, sponsor_type: "ORGANIZER", currency: "VND", used_count: previous?.used_count ?? 0, publication: publish ? "PUBLISHED" : previous?.publication ?? "DRAFT", is_active: publish ? true : previous?.is_active ?? false };
  persist(eventId, { group_offers: data.group_offers, vouchers: previous ? data.vouchers.map((item) => item.id === id ? saved : item) : [...data.vouchers, saved] });
  return { data: saved, meta: {} };
}

/** Inline activation never bypasses event suspension, expiry, exhausted usage or future start. */
export function mockToggleVoucher(eventId: string, id: string): ApiResponse<null> {
  const event = writable(eventId); const data = mockGetPromotions(eventId).data;
  const voucher = data.vouchers.find((item) => item.id === id);
  if (!voucher) throw new ApiError("BOOKING_PROMOTION_NOT_FOUND", "Voucher no longer exists", 404);
  const state = event.is_sale_paused ? "SALE_PAUSED" : "ON_SALE";
  const status = voucherStatus(voucher, state, Date.now());
  if (event.is_sale_paused || !["ACTIVE", "PAUSED"].includes(status)) throw new ApiError("BOOKING_PROMOTIONS_PAUSED", "Cannot change voucher state", 409);
  persist(eventId, { group_offers: data.group_offers, vouchers: data.vouchers.map((item) => item.id === id ? { ...item, is_active: !item.is_active } : item) });
  return { data: null, meta: {} };
}

/** Group offers belong to a single eligible class and use the same integer discount rules. */
export function mockSaveGroupOffer(eventId: string, id: string | null, values: GroupOfferValues): ApiResponse<null> {
  writable(eventId); const data = mockGetPromotions(eventId).data;
  const ticket = data.ticket_classes.find((item) => item.id === values.ticket_class_id);
  if (!ticket || (ticket.price ?? 0) <= 0 || Object.keys(groupOfferIssues(values, ticket.maxPerOrder ?? 0)).length) throw new ApiError("BOOKING_PROMOTION_INVALID", "Check group conditions", 422);
  const saved = { ...values, id: id ?? crypto.randomUUID() };
  if (id && !data.group_offers.some((item) => item.id === id)) throw new ApiError("BOOKING_PROMOTION_NOT_FOUND", "Group offer no longer exists", 404);
  persist(eventId, { vouchers: data.vouchers, group_offers: id ? data.group_offers.map((item) => item.id === id ? saved : item) : [...data.group_offers, saved] });
  return { data: null, meta: {} };
}
