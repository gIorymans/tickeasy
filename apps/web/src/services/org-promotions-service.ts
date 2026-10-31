import { API_PATHS, IS_MOCK_API, usesLiveApi } from "@/config/api";
import { ApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import type { ApiResponse } from "@/lib/api/types";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";
import { MOCK_PROMOTIONS_COOKIE, mockGetPromotions, mockSaveGroupOffer, mockSaveVoucher, mockToggleVoucher } from "@/mocks/org-promotions.mock";
import type { GroupOfferValues, OrgPromotionsDto, OrgVoucherApiDto, OrgVoucherDto, VoucherValues } from "@/types/org-promotions";

const JSON_HEADERS = { "Content-Type": "application/json" };

function requireAdapter() { if (!IS_MOCK_API) throw new ApiError("BOOKING_PROMOTIONS_UNAVAILABLE", "Promotion Gateway is not connected", 503); }

function voucherPath(eventId: string, voucherId?: string, action?: "pause" | "activate"): string {
  const base = `${API_PATHS.orgEvents}/${encodeURIComponent(eventId)}/vouchers`;
  if (!voucherId) return base;
  return `${base}/${encodeURIComponent(voucherId)}${action ? `/${action}` : ""}`;
}

/** Booking's voucher in the shape the promotion screens were built on. */
function toVoucher(dto: OrgVoucherApiDto): OrgVoucherDto {
  return {
    id: dto.id, event_id: dto.eventId, sponsor_type: "ORGANIZER", currency: "VND", code: dto.code,
    discount_type: dto.discountType, discount_value: dto.discountValue, max_discount_amount: dto.maxDiscountAmount,
    valid_from: dto.validFrom, valid_until: dto.validUntil, max_usage: dto.maxUsage, used_count: dto.usedCount,
    per_account_limit: dto.perAccountLimit, minimum_order_amount: dto.minOrderAmount,
    scope: dto.scope === "EVENT" ? "EVENT" : "TICKET_CLASSES", ticket_class_ids: dto.ticketTypeIds,
    exclude_automatic_offers: dto.excludeAutomaticOffers,
    publication: dto.status === "DRAFT" ? "DRAFT" : "PUBLISHED",
    // Exhausted and expired vouchers are shown from usage and dates, so only a pause turns this off.
    is_active: dto.status !== "DRAFT" && dto.status !== "PAUSED",
  };
}

/** Request body of Booking's create and update; a whole-event voucher sends no ticket types. */
function toRequestBody(values: VoucherValues) {
  return {
    code: values.code.trim(), discountType: values.discount_type, discountValue: values.discount_value,
    maxDiscountAmount: values.discount_type === "PERCENTAGE" ? values.max_discount_amount : null,
    validFrom: values.valid_from, validUntil: values.valid_until, maxUsage: values.max_usage,
    perAccountLimit: values.per_account_limit, minOrderAmount: values.minimum_order_amount,
    ticketTypeIds: values.scope === "EVENT" ? [] : values.ticket_class_ids,
    excludeAutomaticOffers: values.exclude_automatic_offers,
  };
}

/**
 * Ticket classes, group offers and the fee rate come from Catalog, whose organizer APIs are not
 * built yet: mock mode still serves them, real mode fails visibly.
 */
async function loadPromotionContext(eventId: string, signal?: AbortSignal): Promise<Omit<OrgPromotionsDto, "vouchers">> {
  if (!IS_MOCK_API) throw new ApiError("CATALOG_PROMOTION_CONTEXT_UNAVAILABLE", "Ticket classes, group offers and fee rate are not served by Catalog yet", 503);
  const { ticket_classes, group_offers, fee_rate_bp } = (await withMockLatency(() => mockGetPromotions(eventId), signal)).data;
  return { ticket_classes, group_offers, fee_rate_bp };
}

/**
 * Load organizer promotions. With live vouchers, `GET .../events/{eventId}/vouchers` on Booking
 * replaces the mock ledger; the rest of the screen keeps its mock source until Catalog has APIs.
 */
export async function loadOrgPromotions(eventId: string, signal?: AbortSignal): Promise<ApiResponse<OrgPromotionsDto>> {
  if (usesLiveApi("vouchers")) {
    const [vouchers, context] = await Promise.all([apiRequest<OrgVoucherApiDto[]>(voucherPath(eventId), { signal }), loadPromotionContext(eventId, signal)]);
    return { data: { ...context, vouchers: vouchers.data.map(toVoucher) }, meta: {} };
  }
  requireAdapter();
  return withMockLatency(() => mockGetPromotions(eventId), signal, readMockCookie(MOCK_PROMOTIONS_COOKIE) === "loading" ? 8_000 : 300);
}

/**
 * Save validated voucher conditions without losing entered values on failure. Live: `POST` creates
 * a draft or `PATCH` updates every field, then `POST .../activate` publishes when asked.
 * @throws ApiError `ERR_VOUCHER_CODE_TAKEN` (409), other `ERR_VOUCHER_*` validation codes (400)
 */
export async function saveOrgVoucher(eventId: string, id: string | null, values: VoucherValues, publish: boolean): Promise<ApiResponse<OrgVoucherDto>> {
  if (usesLiveApi("vouchers")) {
    const body = JSON.stringify(toRequestBody(values));
    let saved = id
      ? await apiRequest<OrgVoucherApiDto>(voucherPath(eventId, id), { method: "PATCH", headers: JSON_HEADERS, body })
      : await apiRequest<OrgVoucherApiDto>(voucherPath(eventId), { method: "POST", headers: JSON_HEADERS, body });
    if (publish && saved.data.status === "DRAFT") {
      saved = await apiRequest<OrgVoucherApiDto>(voucherPath(eventId, saved.data.id, "activate"), { method: "POST" });
    }
    return { data: toVoucher(saved.data), meta: {} };
  }
  requireAdapter(); return withMockLatency(() => mockSaveVoucher(eventId, id, values, publish));
}

/**
 * Pause an active code or reactivate a paused one after fresh authorization checks.
 * @param activate true to activate, false to pause
 * @throws ApiError `ERR_VOUCHER_STATUS_TRANSITION_INVALID` (409) when expired or out of uses
 */
export async function toggleOrgVoucher(eventId: string, id: string, activate: boolean) {
  if (usesLiveApi("vouchers")) {
    const saved = await apiRequest<OrgVoucherApiDto>(voucherPath(eventId, id, activate ? "activate" : "pause"), { method: "POST" });
    return { data: toVoucher(saved.data), meta: {} };
  }
  requireAdapter(); return withMockLatency(() => mockToggleVoucher(eventId, id));
}

/** Create or edit automatic group discount conditions (Catalog group discounts, still mocked). */
export async function saveOrgGroupOffer(eventId: string, id: string | null, values: GroupOfferValues) {
  requireAdapter(); return withMockLatency(() => mockSaveGroupOffer(eventId, id, values));
}
