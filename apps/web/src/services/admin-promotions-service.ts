import { API_PATHS } from "@/config/api";
import { PromotionValidationError, type PromotionFormErrors } from "@/lib/admin/promotion-form";
import { ApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import type { SpringPageDto } from "@/lib/api/types";
import type {
  PlatformVoucherApiDto,
  PromotionDetailDto,
  PromotionDto,
  PromotionInput,
  PromotionListMeta,
  PromotionScopeTargetDto,
  PromotionSortKey,
  PromotionStatus,
  VoucherUsageApiDto,
} from "@/types/admin";
import type { LocalizedTextDto, PublicEventPageDto, PublicEventSummaryDto, PublicLocalizedTextDto } from "@/types/catalog";

const JSON_HEADERS = { "Content-Type": "application/json" };
const STATUSES: readonly PromotionStatus[] = ["ACTIVE", "PAUSED", "EXHAUSTED", "EXPIRED", "DRAFT"];
/** The latest uses shown on the detail page; older ones only count in the totals. */
const USAGE_HISTORY_LIMIT = 50;
/** Booking's `sortBy` for each sortable column. */
const SORT_FIELDS: Record<PromotionSortKey, string> = { code: "code", validUntil: "validUntil", usage: "usedCount" };
const VOUCHER_NOT_FOUND = "ERR_VOUCHER_NOT_FOUND";

/** Category as Catalog returns it from `GET /api/v1/categories`. */
interface CatalogCategoryApiDto {
  id: string;
  slug: string;
  name: LocalizedTextDto;
  displayOrder: number;
}

export interface PromotionListQuery {
  status: PromotionStatus;
  keyword?: string;
  sort?: PromotionSortKey;
  direction?: "asc" | "desc";
  /** Starts at 1, like the list URL. */
  page?: number;
  pageSize?: number;
}

export interface PromotionListPayload {
  items: PromotionDto[];
  meta: PromotionListMeta;
}

/** Categories and events a voucher can be limited to. */
export interface PromotionScopeOptions {
  categories: PromotionScopeTargetDto[];
  events: PromotionScopeTargetDto[];
}

/** A save, and whether the publish asked with it went through. */
export interface SavedPromotion {
  promotion: PromotionDto;
  /** The voucher was saved as a draft but activating it failed; it can be published again. */
  publishFailed: boolean;
}

function voucherPath(id?: string, action?: "pause" | "activate" | "usages"): string {
  if (!id) return API_PATHS.adminVouchers;
  return `${API_PATHS.adminVouchers}/${encodeURIComponent(id)}${action ? `/${action}` : ""}`;
}

/** Names of the voucher targets; an id the options do not know is shown as it is. */
function targetsOf(dto: PlatformVoucherApiDto, options: PromotionScopeOptions): PromotionScopeTargetDto[] {
  if (dto.targetType === "ALL") return [];
  const pool = dto.targetType === "CATEGORY" ? options.categories : options.events;
  return dto.targetIds.map(
    (id) => pool.find((item) => item.id.toLowerCase() === id.toLowerCase()) ?? { id, name: { vi: id, en: id } },
  );
}

function toPromotion(dto: PlatformVoucherApiDto, options: PromotionScopeOptions): PromotionDto {
  return {
    id: dto.id,
    code: dto.code,
    discount_type: dto.discountType,
    discount_value: dto.discountValue,
    max_discount: dto.discountType === "PERCENTAGE" ? dto.maxDiscountAmount : null,
    scope_type: dto.targetType,
    scope_targets: targetsOf(dto, options),
    // A platform voucher always has a period and a usage limit; Booking refuses one without.
    valid_from: dto.validFrom ?? "",
    valid_until: dto.validUntil ?? "",
    max_usage: dto.maxUsage ?? 0,
    used_count: dto.usedCount,
    per_account_limit: dto.perAccountLimit,
    min_order_value: dto.minOrderAmount,
    status: dto.status,
    budget_spent: dto.budgetSpent,
    created_at: dto.createdAt,
  };
}

/** Body of Booking's create and update; every field is sent, so an update replaces them all. */
function toRequestBody(input: PromotionInput) {
  return {
    code: input.code,
    discountType: input.discount_type,
    discountValue: input.discount_value,
    maxDiscountAmount: input.discount_type === "PERCENTAGE" ? input.max_discount : null,
    targetType: input.scope_type,
    targetIds: input.scope_type === "ALL" ? [] : input.scope_target_ids,
    validFrom: input.valid_from,
    validUntil: input.valid_until,
    maxUsage: input.max_usage,
    perAccountLimit: input.per_account_limit,
    minOrderAmount: input.min_order_value,
  };
}

/** Field of the form each Booking validation code points at. */
const FIELD_ERRORS: Record<string, (input: PromotionInput) => PromotionFormErrors> = {
  ERR_VOUCHER_CODE_TAKEN: () => ({ code: "codeTaken" }),
  ERR_VOUCHER_CODE_LOCKED: () => ({ code: "codeLocked" }),
  ERR_VOUCHER_CODE_INVALID: () => ({ code: "codeInvalid" }),
  ERR_VOUCHER_DISCOUNT_INVALID: (input) => ({
    discount_value: input.discount_type === "PERCENTAGE" ? "percentInvalid" : "amountInvalid",
  }),
  ERR_VOUCHER_TARGET_INVALID: () => ({ scope_target_ids: "scopeTargetsRequired" }),
  ERR_VOUCHER_PERIOD_INVALID: (input) => ({
    valid_until: Date.parse(input.valid_until) <= Date.now() ? "validUntilPast" : "validUntilBeforeFrom",
  }),
  // The form already checks the limits; what Booking alone sees is uses made since it opened.
  ERR_VOUCHER_LIMIT_INVALID: () => ({ max_usage: "maxUsageBelowUsed" }),
};

/** Rethrows a validation refusal as the field errors the form shows. */
async function withFieldErrors<T>(input: PromotionInput, request: Promise<T>): Promise<T> {
  try {
    return await request;
  } catch (error) {
    const errors = error instanceof ApiError ? FIELD_ERRORS[error.code]?.(input) : undefined;
    throw errors ? new PromotionValidationError(errors) : error;
  }
}

/** Largest page Catalog's public event search accepts (`EventSearchCriteria.MAX_PAGE_SIZE`). */
const EVENT_PAGE_SIZE = 50;
/** Stops paging after this many events; the picker filters them in the browser. */
const EVENT_PAGE_LIMIT = 20;

function bothLocales(text: PublicLocalizedTextDto): { vi: string; en: string } {
  return { vi: text.vi ?? text.en ?? "", en: text.en ?? text.vi ?? "" };
}

function toScopeEvent(event: PublicEventSummaryDto): PromotionScopeTargetDto {
  return {
    id: event.id,
    name: bothLocales(event.name),
    banner_url: event.bannerUrl ?? undefined,
    category_name: event.category ? bothLocales(event.category.name) : undefined,
    city_name: bothLocales(event.venue.city.name),
    venue_name: bothLocales(event.venue.name),
    starts_at: event.nextSessionStartsAt,
  };
}

/**
 * Events a voucher can target: every published upcoming event from Catalog's public search, read
 * page by page. Catalog has no admin event search, so an event that has ended drops out of this list
 * and a voucher still limited to it shows its id.
 */
async function loadScopeEvents(signal?: AbortSignal): Promise<PromotionScopeTargetDto[]> {
  const events: PromotionScopeTargetDto[] = [];
  for (let page = 0; page < EVENT_PAGE_LIMIT; page += 1) {
    const query = new URLSearchParams({ page: String(page), size: String(EVENT_PAGE_SIZE) });
    const { data } = await apiRequest<PublicEventPageDto>(`${API_PATHS.events}?${query}`, { signal });
    events.push(...data.content.map(toScopeEvent));
    if (page + 1 >= data.totalPages) break;
  }
  return events;
}

/** Categories and events from Catalog, read together. */
export async function loadPromotionScopeOptions(signal?: AbortSignal): Promise<PromotionScopeOptions> {
  const [categories, events] = await Promise.all([
    apiRequest<CatalogCategoryApiDto[]>(API_PATHS.categories, { signal }),
    loadScopeEvents(signal),
  ]);
  return {
    categories: [...categories.data]
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((category) => ({ id: category.id, name: { ...category.name } })),
    events,
  };
}

/**
 * One page of platform vouchers with the count of every status tab. Booking answers one status per
 * request, so the other tabs are counted with one-row pages.
 */
export async function listPromotions(
  query: PromotionListQuery,
  options: PromotionScopeOptions,
  signal?: AbortSignal,
): Promise<PromotionListPayload> {
  const keyword = query.keyword?.trim() ?? "";
  const search = (status: PromotionStatus, page: number, size: number) =>
    new URLSearchParams({
      status,
      page: String(page),
      size: String(size),
      sortBy: SORT_FIELDS[query.sort ?? "validUntil"],
      sortDirection: query.direction === "desc" ? "DESC" : "ASC",
      ...(keyword ? { keyword } : {}),
    });
  const pageSize = Math.max(1, query.pageSize ?? 25);
  const others = STATUSES.filter((status) => status !== query.status);
  const [page, ...counts] = await Promise.all([
    apiRequest<SpringPageDto<PlatformVoucherApiDto>>(
      `${voucherPath()}?${search(query.status, Math.max(1, query.page ?? 1) - 1, pageSize)}`,
      { signal },
    ),
    ...others.map((status) =>
      apiRequest<SpringPageDto<PlatformVoucherApiDto>>(`${voucherPath()}?${search(status, 0, 1)}`, { signal }),
    ),
  ]);
  const countsByStatus = { [query.status]: page.data.totalElements } as Record<PromotionStatus, number>;
  others.forEach((status, index) => {
    countsByStatus[status] = counts[index].data.totalElements;
  });
  return {
    items: page.data.content.map((dto) => toPromotion(dto, options)),
    meta: { total: page.data.totalElements, counts_by_status: countsByStatus },
  };
}

/** A voucher with its latest uses; null when Booking has no platform voucher with this id. */
export async function getPromotion(
  id: string,
  options: PromotionScopeOptions,
  signal?: AbortSignal,
): Promise<PromotionDetailDto | null> {
  try {
    const usageSearch = new URLSearchParams({
      page: "0",
      size: String(USAGE_HISTORY_LIMIT),
      sortBy: "usedAt",
      sortDirection: "DESC",
    });
    const [voucher, usages] = await Promise.all([
      apiRequest<PlatformVoucherApiDto>(voucherPath(id), { signal }),
      apiRequest<SpringPageDto<VoucherUsageApiDto>>(`${voucherPath(id, "usages")}?${usageSearch}`, { signal }),
    ]);
    return {
      ...toPromotion(voucher.data, options),
      usages: usages.data.content.map((usage) => ({
        id: usage.id,
        order_id: usage.orderId,
        account_id: usage.accountId,
        discount_amount: usage.discountAmount,
        used_at: usage.usedAt,
      })),
    };
  } catch (error) {
    if (error instanceof ApiError && error.code === VOUCHER_NOT_FOUND) return null;
    throw error;
  }
}

/**
 * Creates a voucher (Booking stores it as a draft) or updates one, then activates it when asked
 * to publish a draft. A failed activation keeps the saved draft and reports it.
 * @param id voucher to update; null to create one
 * @throws PromotionValidationError when Booking refuses a field
 */
export async function savePromotion(
  id: string | null,
  input: PromotionInput,
  publish: boolean,
  options: PromotionScopeOptions,
): Promise<SavedPromotion> {
  const body = JSON.stringify(toRequestBody(input));
  const saved = await withFieldErrors(
    input,
    id
      ? apiRequest<PlatformVoucherApiDto>(voucherPath(id), { method: "PATCH", headers: JSON_HEADERS, body })
      : apiRequest<PlatformVoucherApiDto>(voucherPath(), { method: "POST", headers: JSON_HEADERS, body }),
  );
  if (!publish || saved.data.status !== "DRAFT") {
    return { promotion: toPromotion(saved.data, options), publishFailed: false };
  }
  try {
    const active = await apiRequest<PlatformVoucherApiDto>(voucherPath(saved.data.id, "activate"), { method: "POST" });
    return { promotion: toPromotion(active.data, options), publishFailed: false };
  } catch {
    return { promotion: toPromotion(saved.data, options), publishFailed: true };
  }
}

/**
 * Pauses an active voucher, or activates a paused one or a draft.
 * @throws ApiError `ERR_VOUCHER_STATUS_TRANSITION_INVALID` (409) when expired or out of uses
 */
export async function setPromotionActive(
  id: string,
  active: boolean,
  options: PromotionScopeOptions,
): Promise<PromotionDto> {
  const saved = await apiRequest<PlatformVoucherApiDto>(voucherPath(id, active ? "activate" : "pause"), { method: "POST" });
  return toPromotion(saved.data, options);
}
