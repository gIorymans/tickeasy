import { normalizePromotionCode, PromotionValidationError, validatePromotionInput } from "@/lib/admin/promotion-form";
import { matchesSearchTerm } from "@/lib/admin/search-match";
import type { ApiResponse } from "@/lib/api/types";
import type {
  PromotionDetailDto,
  PromotionDto,
  PromotionInput,
  PromotionListMeta,
  PromotionScopeTargetDto,
  PromotionScopeType,
  PromotionSortKey,
  PromotionStatus,
  PromotionUsageDto,
} from "@/types/admin";
import { appendMockAuditEntry, MOCK_CURRENT_ADMIN, seedMockAuditLog } from "./admin-review.mock";
import { CATEGORIES, listMockEventSummaries } from "./catalog.mock";
import { withMockLatency } from "./mock-utils";
import { assertMockSession } from "./session.mock";

const NOW_MS = Date.now();
const DAY_MS = 24 * 3_600_000;
const at = (isoUtc: string) => new Date(isoUtc).toISOString();
/** The latest uses shown on the detail page; older ones only count in the totals. */
const USAGE_HISTORY_LIMIT = 50;
const count = (value: number) => value.toLocaleString("vi-VN");

export interface PromotionListQuery {
  status: PromotionStatus;
  keyword?: string;
  sort?: PromotionSortKey;
  direction?: "asc" | "desc";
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

/** Stored voucher; the status is derived from the draft and pause flags, dates and uses. */
interface PromotionRecord extends Omit<PromotionDto, "status" | "scope_targets" | "budget_spent"> {
  scope_target_ids: string[];
  is_draft: boolean;
  /** booking `vouchers.is_active`; false while paused. */
  is_active: boolean;
  budget_spent: number;
  usages: PromotionUsageDto[];
}

function scopeOptions(): PromotionScopeOptions {
  return {
    categories: [...CATEGORIES]
      .sort((a, b) => a.display_order - b.display_order)
      .map((category) => ({ id: category.id, name: { ...category.name } })),
    events: listMockEventSummaries()
      .filter((event) => event.status !== "CANCELLED")
      .map((event) => ({
        id: event.id,
        name: { ...event.name },
        banner_url: event.banner_url,
        category_name: { ...event.category.name },
        city_name: { ...event.venue.city.name },
        venue_name: { ...event.venue.name },
        starts_at: event.next_session?.starts_at ?? null,
      })),
  };
}

function targetsOf(type: PromotionScopeType, ids: string[]): PromotionScopeTargetDto[] {
  if (type === "ALL") return [];
  const options = scopeOptions();
  const pool = type === "CATEGORY" ? options.categories : options.events;
  return ids.flatMap((id) => pool.filter((item) => item.id === id));
}

/** Draft, then the final states, then paused; a voucher whose start is ahead still counts as active. */
function statusOf(record: PromotionRecord, nowMs: number): PromotionStatus {
  if (record.is_draft) return "DRAFT";
  if (Date.parse(record.valid_until) <= nowMs) return "EXPIRED";
  if (record.used_count >= record.max_usage) return "EXHAUSTED";
  if (!record.is_active) return "PAUSED";
  return "ACTIVE";
}

const EVENT_IDS = listMockEventSummaries().map((event) => event.id);

/** Deterministic usage history: the latest uses, newest first, with plausible amounts. */
function buildUsages(code: string, count: number, lastUsedMs: number, discount: (index: number) => number, eventIds: string[]) {
  const events = listMockEventSummaries();
  return Array.from({ length: Math.min(count, USAGE_HISTORY_LIMIT) }, (_, index): PromotionUsageDto => {
    const eventId = eventIds[index % eventIds.length];
    const event = events.find((item) => item.id === eventId) ?? events[0];
    return {
      id: `${code}-use-${index}`,
      order_id: `TE${(2610_0000 + count * 7 - index * 13).toString().padStart(8, "0")}`,
      account_id: `mock-acc-${index}`,
      discount_amount: discount(index),
      used_at: new Date(lastUsedMs - index * 3.7 * 3_600_000).toISOString(),
    };
  });
}

function record(
  input: Omit<PromotionRecord, "usages" | "budget_spent" | "created_at"> & {
    created_at?: string;
    /** Average discount per use, VND, for the budget of uses older than the history. */
    averageDiscount: number;
    usageEventIds?: string[];
  },
): PromotionRecord {
  const { averageDiscount, usageEventIds, ...rest } = input;
  const lastUsedMs = Math.min(NOW_MS, Date.parse(rest.valid_until)) - 2 * 3_600_000;
  const ids = usageEventIds ?? (rest.scope_type === "EVENT" ? rest.scope_target_ids : EVENT_IDS);
  const usages = buildUsages(
    rest.code,
    rest.used_count,
    lastUsedMs,
    (index) => Math.round((averageDiscount * (0.7 + ((index * 37) % 60) / 100)) / 1000) * 1000,
    ids,
  );
  return {
    ...rest,
    created_at: rest.created_at ?? new Date(Date.parse(rest.valid_from) - 5 * DAY_MS).toISOString(),
    usages,
    budget_spent: rest.used_count * averageDiscount,
  };
}

const CATEGORY_ID = (slug: string) => CATEGORIES.find((category) => category.slug === slug)?.id ?? slug;

const promotionsDb: PromotionRecord[] = [
  record({
    id: "promo-001",
    code: "TICKEASY10",
    discount_type: "PERCENTAGE",
    discount_value: 10,
    max_discount: 100_000,
    scope_type: "ALL",
    scope_target_ids: [],
    valid_from: at("2026-09-30T17:00:00Z"),
    valid_until: at("2026-12-31T16:59:00Z"),
    max_usage: 5_000,
    used_count: 1_834,
    per_account_limit: 1,
    min_order_value: 300_000,
    is_draft: false,
    is_active: true,
    averageDiscount: 68_000,
  }),
  record({
    id: "promo-002",
    code: "MUSIC50K",
    discount_type: "FIXED_AMOUNT",
    discount_value: 50_000,
    max_discount: null,
    scope_type: "CATEGORY",
    scope_target_ids: [CATEGORY_ID("am-nhac")],
    valid_from: at("2026-10-14T17:00:00Z"),
    valid_until: at("2026-11-15T16:59:00Z"),
    max_usage: 2_000,
    used_count: 412,
    per_account_limit: 2,
    min_order_value: 500_000,
    is_draft: false,
    is_active: true,
    averageDiscount: 50_000,
    usageEventIds: ["6711b2e0d3c2b4e5f6070001", "6711b2e0d3c2b4e5f6070003", "6711b2e0d3c2b4e5f6070011"],
  }),
  record({
    id: "promo-003",
    code: "KHOINGHIEP20",
    discount_type: "PERCENTAGE",
    discount_value: 20,
    max_discount: 200_000,
    scope_type: "EVENT",
    scope_target_ids: ["6711b2e0d3c2b4e5f6070012"],
    valid_from: at("2026-09-30T17:00:00Z"),
    valid_until: at("2026-11-01T16:59:00Z"),
    max_usage: 300,
    used_count: 300,
    per_account_limit: 1,
    min_order_value: 0,
    is_draft: false,
    is_active: true,
    averageDiscount: 146_000,
  }),
  record({
    id: "promo-004",
    code: "SUMMER2026",
    discount_type: "PERCENTAGE",
    discount_value: 15,
    max_discount: 150_000,
    scope_type: "ALL",
    scope_target_ids: [],
    valid_from: at("2026-05-31T17:00:00Z"),
    valid_until: at("2026-08-31T16:59:00Z"),
    max_usage: 10_000,
    used_count: 7_421,
    per_account_limit: 1,
    min_order_value: 200_000,
    is_draft: false,
    is_active: true,
    averageDiscount: 92_000,
  }),
  record({
    id: "promo-005",
    code: "FLASH1111",
    discount_type: "PERCENTAGE",
    discount_value: 11,
    max_discount: 111_000,
    scope_type: "ALL",
    scope_target_ids: [],
    valid_from: at("2026-11-10T17:00:00Z"),
    valid_until: at("2026-11-11T16:59:00Z"),
    max_usage: 1_111,
    used_count: 0,
    per_account_limit: 1,
    min_order_value: 0,
    is_draft: false,
    is_active: true,
    averageDiscount: 0,
  }),
  record({
    id: "promo-006",
    code: "THETHAO30K",
    discount_type: "FIXED_AMOUNT",
    discount_value: 30_000,
    max_discount: null,
    scope_type: "CATEGORY",
    scope_target_ids: [CATEGORY_ID("the-thao"), CATEGORY_ID("le-hoi")],
    valid_from: at("2026-09-30T17:00:00Z"),
    valid_until: at("2026-12-15T16:59:00Z"),
    max_usage: 1_000,
    used_count: 87,
    per_account_limit: 1,
    min_order_value: 150_000,
    is_draft: false,
    is_active: false,
    averageDiscount: 30_000,
    usageEventIds: ["6711b2e0d3c2b4e5f6070002", "6711b2e0d3c2b4e5f6070009", "6711b2e0d3c2b4e5f6070013"],
  }),
  record({
    id: "promo-007",
    code: "JAZZHOTAY100K",
    discount_type: "FIXED_AMOUNT",
    discount_value: 100_000,
    max_discount: null,
    scope_type: "EVENT",
    scope_target_ids: ["6711b2e0d3c2b4e5f6070011"],
    valid_from: at("2026-10-19T17:00:00Z"),
    valid_until: at("2026-10-30T11:00:00Z"),
    max_usage: 100,
    used_count: 25,
    per_account_limit: 1,
    min_order_value: 1_000_000,
    is_draft: false,
    is_active: true,
    averageDiscount: 100_000,
  }),
  record({
    id: "promo-008",
    code: "NOEL2026",
    discount_type: "PERCENTAGE",
    discount_value: 12,
    max_discount: 120_000,
    scope_type: "ALL",
    scope_target_ids: [],
    valid_from: at("2026-12-14T17:00:00Z"),
    valid_until: at("2026-12-25T16:59:00Z"),
    max_usage: 2_000,
    used_count: 0,
    per_account_limit: 1,
    min_order_value: 300_000,
    is_draft: true,
    is_active: true,
    averageDiscount: 0,
    created_at: new Date(NOW_MS - 2 * DAY_MS).toISOString(),
  }),
  record({
    id: "promo-009",
    code: "SANKHAUTET",
    discount_type: "FIXED_AMOUNT",
    discount_value: 80_000,
    max_discount: null,
    scope_type: "CATEGORY",
    scope_target_ids: [CATEGORY_ID("san-khau")],
    valid_from: at("2027-01-24T17:00:00Z"),
    valid_until: at("2027-02-14T16:59:00Z"),
    max_usage: 800,
    used_count: 0,
    per_account_limit: 1,
    min_order_value: 400_000,
    is_draft: true,
    is_active: true,
    averageDiscount: 0,
    created_at: new Date(NOW_MS - 1 * DAY_MS).toISOString(),
  }),
  record({
    id: "promo-010",
    code: "MOMO5",
    discount_type: "PERCENTAGE",
    discount_value: 5,
    max_discount: 50_000,
    scope_type: "ALL",
    scope_target_ids: [],
    valid_from: at("2026-07-31T17:00:00Z"),
    valid_until: at("2026-09-30T16:59:00Z"),
    max_usage: 3_000,
    used_count: 1_209,
    per_account_limit: 3,
    min_order_value: 0,
    is_draft: false,
    is_active: false,
    averageDiscount: 24_000,
  }),
];

promotionsDb.forEach((promotion) => {
  const entries = [
    {
      id: `${promotion.id}-created`,
      occurred_at: promotion.created_at,
      actor: MOCK_CURRENT_ADMIN,
      action: promotion.is_draft ? `Tạo bản nháp mã ${promotion.code}` : `Tạo và phát hành mã ${promotion.code}`,
      note: null,
    },
  ];
  if (!promotion.is_active) {
    entries.push({
      id: `${promotion.id}-paused`,
      occurred_at: new Date(Math.min(NOW_MS, Date.parse(promotion.valid_until)) - 3 * DAY_MS).toISOString(),
      actor: MOCK_CURRENT_ADMIN,
      action: `Tạm dừng mã (đã dùng ${count(promotion.used_count)}/${count(promotion.max_usage)} lượt)`,
      note: null,
    });
  }
  seedMockAuditLog(promotion.id, entries);
});

function toDto(promotion: PromotionRecord, nowMs: number): PromotionDto {
  return {
    id: promotion.id,
    code: promotion.code,
    discount_type: promotion.discount_type,
    discount_value: promotion.discount_value,
    max_discount: promotion.max_discount,
    scope_type: promotion.scope_type,
    scope_targets: targetsOf(promotion.scope_type, promotion.scope_target_ids),
    valid_from: promotion.valid_from,
    valid_until: promotion.valid_until,
    max_usage: promotion.max_usage,
    used_count: promotion.used_count,
    per_account_limit: promotion.per_account_limit,
    min_order_value: promotion.min_order_value,
    status: statusOf(promotion, nowMs),
    budget_spent: promotion.budget_spent,
    created_at: promotion.created_at,
  };
}

function toDetail(promotion: PromotionRecord, nowMs: number): PromotionDetailDto {
  return { ...toDto(promotion, nowMs), usages: promotion.usages.map((usage) => ({ ...usage })) };
}

const COMPARATORS: Record<PromotionSortKey, (a: PromotionDto, b: PromotionDto) => number> = {
  code: (a, b) => a.code.localeCompare(b.code),
  validUntil: (a, b) => a.valid_until.localeCompare(b.valid_until),
  usage: (a, b) => a.used_count / a.max_usage - b.used_count / b.max_usage,
};

/** Mock of `GET /api/v1/admin/vouchers?sponsor_type=PLATFORM` (TASK 17.1). */
export function mockListPromotions(
  query: PromotionListQuery,
  signal?: AbortSignal,
): Promise<ApiResponse<PromotionListPayload>> {
  assertMockSession();
  return withMockLatency(() => {
    const nowMs = Date.now();
    const keyword = query.keyword?.trim() ?? "";
    const rows = promotionsDb.map((item) => toDto(item, nowMs)).filter((row) => !keyword || matchesSearchTerm(row.code, keyword));
    const counts: Record<PromotionStatus, number> = { ACTIVE: 0, PAUSED: 0, EXHAUSTED: 0, EXPIRED: 0, DRAFT: 0 };
    rows.forEach((row) => {
      counts[row.status] += 1;
    });
    const factor = query.direction === "desc" ? -1 : 1;
    const sorted = rows
      .filter((row) => row.status === query.status)
      .sort((a, b) => COMPARATORS[query.sort ?? "validUntil"](a, b) * factor);
    const pageSize = Math.max(1, query.pageSize ?? 25);
    const page = Math.max(1, query.page ?? 1);
    return {
      data: { items: sorted.slice((page - 1) * pageSize, page * pageSize), meta: { total: sorted.length, counts_by_status: counts } },
      meta: {},
    };
  }, signal);
}

/** Mock of `GET /api/v1/admin/vouchers/{id}`; null when the id is unknown (TASK 17.3). */
export function mockGetPromotion(id: string, signal?: AbortSignal): Promise<ApiResponse<PromotionDetailDto | null>> {
  assertMockSession();
  return withMockLatency(() => {
    const promotion = promotionsDb.find((item) => item.id === id);
    return { data: promotion ? toDetail(promotion, Date.now()) : null, meta: {} };
  }, signal);
}

/** Categories and events a voucher can be limited to. */
export function mockGetPromotionScopeOptions(signal?: AbortSignal): Promise<ApiResponse<PromotionScopeOptions>> {
  assertMockSession();
  return withMockLatency(() => ({ data: scopeOptions(), meta: {} }), signal, 150);
}

function findOrThrow(id: string): PromotionRecord {
  const promotion = promotionsDb.find((item) => item.id === id);
  if (!promotion) throw new Error(`Không tìm thấy mã giảm giá ${id}.`);
  return promotion;
}

/** Same rules as the form, checked again on save like the gateway would. */
function validate(input: PromotionInput, current: PromotionRecord | null, publish: boolean): void {
  const errors = validatePromotionInput(input, {
    isCodeTaken: (code) => promotionsDb.some((item) => item.code === code && item.id !== current?.id),
    usedCount: current?.used_count ?? 0,
    nowMs: publish ? Date.now() : undefined,
  });
  // Buyers may already have the code from a campaign: it is fixed once published.
  if (current && !current.is_draft && normalizePromotionCode(input.code) !== current.code) errors.code = "codeLocked";
  if (Object.keys(errors).length > 0) throw new PromotionValidationError(errors);
}

function apply(target: PromotionRecord, input: PromotionInput): void {
  target.code = normalizePromotionCode(input.code);
  target.discount_type = input.discount_type;
  target.discount_value = input.discount_value ?? 0;
  target.max_discount = input.discount_type === "PERCENTAGE" ? input.max_discount : null;
  target.scope_type = input.scope_type;
  target.scope_target_ids = input.scope_type === "ALL" ? [] : [...input.scope_target_ids];
  target.valid_from = new Date(input.valid_from).toISOString();
  target.valid_until = new Date(input.valid_until).toISOString();
  target.max_usage = input.max_usage ?? 0;
  target.per_account_limit = input.per_account_limit ?? 1;
  target.min_order_value = input.min_order_value ?? 0;
}

/**
 * Mock of `POST /api/v1/admin/vouchers`.
 * @param publish false saves a draft; true makes the voucher live (it must end in the future)
 */
export function mockCreatePromotion(input: PromotionInput, publish: boolean): Promise<ApiResponse<PromotionDetailDto>> {
  assertMockSession();
  return withMockLatency(() => {
    validate(input, null, publish);
    const promotion: PromotionRecord = {
      id: `promo-${Date.now().toString(16)}`,
      code: "",
      discount_type: "PERCENTAGE",
      discount_value: 0,
      max_discount: null,
      scope_type: "ALL",
      scope_target_ids: [],
      valid_from: "",
      valid_until: "",
      max_usage: 0,
      used_count: 0,
      per_account_limit: 1,
      min_order_value: 0,
      is_draft: !publish,
      is_active: true,
      budget_spent: 0,
      usages: [],
      created_at: new Date().toISOString(),
    };
    apply(promotion, input);
    promotionsDb.push(promotion);
    seedMockAuditLog(promotion.id, []);
    appendMockAuditEntry(promotion.id, publish ? `Tạo và phát hành mã ${promotion.code}` : `Tạo bản nháp mã ${promotion.code}`, null);
    return { data: toDetail(promotion, Date.now()), meta: {} };
  }, undefined, 500);
}

/** Mock of `PUT /api/v1/admin/vouchers/{id}`; a draft may also be published in the same save. */
export function mockUpdatePromotion(
  id: string,
  input: PromotionInput,
  publish: boolean,
): Promise<ApiResponse<PromotionDetailDto>> {
  assertMockSession();
  return withMockLatency(() => {
    const promotion = findOrThrow(id);
    const willPublish = promotion.is_draft && publish;
    validate(input, promotion, willPublish);
    apply(promotion, input);
    if (willPublish) promotion.is_draft = false;
    appendMockAuditEntry(id, willPublish ? `Phát hành mã ${promotion.code}` : `Sửa mã ${promotion.code}`, null);
    return { data: toDetail(promotion, Date.now()), meta: {} };
  }, undefined, 500);
}

/** Mock of `PATCH /api/v1/admin/vouchers/{id}` with `is_active` (TASK 17.3). */
export function mockSetPromotionPaused(id: string, paused: boolean): Promise<ApiResponse<PromotionDetailDto>> {
  assertMockSession();
  return withMockLatency(() => {
    const promotion = findOrThrow(id);
    const status = statusOf(promotion, Date.now());
    if (paused && status !== "ACTIVE") throw new Error("Chỉ tạm dừng được mã đang hoạt động.");
    if (!paused && status !== "PAUSED") throw new Error("Chỉ mở lại được mã đang tạm dừng.");
    promotion.is_active = !paused;
    appendMockAuditEntry(
      id,
      paused
        ? `Tạm dừng mã (đã dùng ${count(promotion.used_count)}/${count(promotion.max_usage)} lượt)`
        : `Mở lại mã (còn ${count(promotion.max_usage - promotion.used_count)} lượt)`,
      null,
    );
    return { data: toDetail(promotion, Date.now()), meta: {} };
  }, undefined, 500);
}
