import { API_PATHS } from "@/config/api";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import type { ApiResponse } from "@/lib/api/types";
import { fetchOrgGroupOffers, fetchOrgTicketClasses, saveOrgGroupOfferToCatalog } from "@/services/org-event-ticketing-service";
import type { GroupOfferValues, OrgPromotionsDto, OrgVoucherApiDto, OrgVoucherDto, VoucherValues } from "@/types/org-promotions";

const JSON_HEADERS = { "Content-Type": "application/json" };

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

/** Platform fee preview is restricted to ORG_MANAGER (`viewFinance`); missing config degrades to null. */
async function fetchEventFeeRateBp(eventId: string, signal?: AbortSignal): Promise<number | null> {
  try {
    const response = await apiRequest<{ platformFeeRateBp: number }>(
      `${API_PATHS.orgEvents}/${encodeURIComponent(eventId)}/fee-preview`,
      { signal },
    );
    return response.data.platformFeeRateBp;
  } catch (error) {
    if (signal?.aborted || (error instanceof DOMException && error.name === "AbortError")) throw error;
    return null;
  }
}

async function loadVouchers(eventId: string, signal?: AbortSignal): Promise<OrgVoucherDto[]> {
  const vouchers = await apiRequest<OrgVoucherApiDto[]>(voucherPath(eventId), { signal });
  return vouchers.data.map(toVoucher);
}

/**
 * Load organizer promotions from Catalog (ticket classes, group discounts, fee preview) and Booking (vouchers).
 * @throws ApiError when a Catalog or Booking request fails
 */
export async function loadOrgPromotions(
  eventId: string,
  canViewFinance: boolean,
  signal?: AbortSignal,
): Promise<ApiResponse<OrgPromotionsDto>> {
  const [ticket_classes, group_offers, fee_rate_bp, vouchers] = await Promise.all([
    fetchOrgTicketClasses(eventId, signal),
    fetchOrgGroupOffers(eventId, signal),
    canViewFinance ? fetchEventFeeRateBp(eventId, signal) : Promise.resolve(null),
    loadVouchers(eventId, signal),
  ]);
  return { data: { ticket_classes, group_offers, fee_rate_bp, vouchers }, meta: {} };
}

/**
 * Read one voucher of the event fresh from Booking, so an edit link opened directly or after another
 * organizer's change starts from the stored values.
 * @returns null when the voucher was deleted or belongs to another event or organization
 * @throws ApiError when Booking fails for any other reason
 */
export async function loadOrgVoucher(eventId: string, voucherId: string, signal?: AbortSignal): Promise<OrgVoucherDto | null> {
  try {
    return toVoucher((await apiRequest<OrgVoucherApiDto>(voucherPath(eventId, voucherId), { signal })).data);
  } catch (cause) {
    if (isApiError(cause) && (cause.code === API_ERROR_CODES.orgVoucherNotFound || cause.status === 404)) return null;
    throw cause;
  }
}

/**
 * Save validated voucher conditions without losing entered values on failure. `POST` creates
 * a draft or `PATCH` updates every field, then `POST .../activate` publishes when asked.
 * @throws ApiError `ERR_VOUCHER_CODE_TAKEN` (409), other `ERR_VOUCHER_*` validation codes (400)
 */
export async function saveOrgVoucher(eventId: string, id: string | null, values: VoucherValues, publish: boolean): Promise<ApiResponse<OrgVoucherDto>> {
  const body = JSON.stringify(toRequestBody(values));
  let saved = id
    ? await apiRequest<OrgVoucherApiDto>(voucherPath(eventId, id), { method: "PATCH", headers: JSON_HEADERS, body })
    : await apiRequest<OrgVoucherApiDto>(voucherPath(eventId), { method: "POST", headers: JSON_HEADERS, body });
  if (publish && saved.data.status === "DRAFT") {
    saved = await apiRequest<OrgVoucherApiDto>(voucherPath(eventId, saved.data.id, "activate"), { method: "POST" });
  }
  return { data: toVoucher(saved.data), meta: {} };
}

/**
 * Pause an active code or reactivate a paused one after fresh authorization checks.
 * @param activate true to activate, false to pause
 * @throws ApiError `ERR_VOUCHER_STATUS_TRANSITION_INVALID` (409) when expired or out of uses
 */
export async function toggleOrgVoucher(eventId: string, id: string, activate: boolean) {
  const saved = await apiRequest<OrgVoucherApiDto>(voucherPath(eventId, id, activate ? "activate" : "pause"), { method: "POST" });
  return { data: toVoucher(saved.data), meta: {} };
}

/** Create or edit automatic group discount conditions. */
export async function saveOrgGroupOffer(eventId: string, id: string | null, values: GroupOfferValues): Promise<unknown> {
  return saveOrgGroupOfferToCatalog(eventId, id, values);
}
