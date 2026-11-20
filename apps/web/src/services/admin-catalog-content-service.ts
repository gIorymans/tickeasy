import { API_PATHS } from "@/config/api";
import { CategoryValidationError, trimCategoryInput, type CategoryFormErrors } from "@/lib/admin/category-form";
import { FeaturedEventError, type FeaturedEventRejection } from "@/lib/admin/featured-events";
import { ApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import type { ApiResponse } from "@/lib/api/types";
import { identityDataRequest } from "@/lib/identity/client";
import type { AdminCategoryDto, AdminCategoryInput, FeaturedEventDto, FeaturedEventState } from "@/types/admin";
import type {
  ContentRemovalResponseDto,
  ContentRemovalTargetField,
  EventStatus,
  LocalizedTextDto,
  PublicEventPageDto,
  PublicEventSummaryDto,
  SalesPauseStateResponseDto,
} from "@/types/catalog";

/** Events shown in the add-event search; the admin narrows the term instead of paging. */
const SEARCH_LIMIT = 20;

/** Category as Catalog returns it from `/api/v1/admin/categories`. */
interface AdminCategoryApiDto {
  id: string;
  slug: string;
  name: LocalizedTextDto;
  displayOrder: number;
  active: boolean;
  eventCount: number;
}

/** Pinned event as Catalog returns it from `/api/v1/admin/featured-events`. */
interface FeaturedEventApiDto {
  eventId: string;
  slug: string;
  name: LocalizedTextDto;
  bannerUrl: string | null;
  /** `name` is null when Identity does not know the organization or cannot be reached. */
  organization: { id: string; name: string | null };
  status: EventStatus;
  salePaused: boolean;
  nextSessionStartsAt: string | null;
  displayOrder: number;
}

/** Form field each Catalog validation code belongs to. */
const CATEGORY_FIELD_ERRORS: Record<string, CategoryFormErrors> = {
  CATALOG_CATEGORY_SLUG_CONFLICT: { slug: "slugTaken" },
  CATALOG_CATEGORY_SLUG_INVALID: { slug: "slugInvalid" },
  CATALOG_CATEGORY_SLUG_UNAVAILABLE: { slug: "slugRequired" },
  CATALOG_CATEGORY_NAME_VI_REQUIRED: { name_vi: "nameViRequired" },
  CATALOG_CATEGORY_NAME_EN_REQUIRED: { name_en: "nameEnRequired" },
};

/** Why Catalog refused to pin an event, as the add dialog explains it. */
const PIN_REJECTIONS: Record<string, FeaturedEventRejection> = {
  CATALOG_EVENT_NOT_FOUND: "notFound",
  CATALOG_FEATURED_EVENT_ALREADY_EXISTS: "alreadyFeatured",
  CATALOG_FEATURED_EVENT_NOT_PUBLISHED: "notPublished",
};

function toCategory(dto: AdminCategoryApiDto): AdminCategoryDto {
  return {
    id: dto.id,
    slug: dto.slug,
    name: dto.name,
    display_order: dto.displayOrder,
    is_active: dto.active,
    event_count: dto.eventCount,
  };
}

/** Rethrows a Catalog validation code as the form field error it stands for. */
function toCategoryError(error: unknown): unknown {
  if (!(error instanceof ApiError)) return error;
  const fieldErrors = CATEGORY_FIELD_ERRORS[error.code];
  return fieldErrors ? new CategoryValidationError(fieldErrors) : error;
}

function categoryPath(id?: string): string {
  return id ? `${API_PATHS.adminCategories}/${encodeURIComponent(id)}` : API_PATHS.adminCategories;
}

/** Every category in display order, enabled or not (TASK 15.1). */
export async function listAdminCategories(signal?: AbortSignal): Promise<AdminCategoryDto[]> {
  const data = await identityDataRequest<AdminCategoryApiDto[]>(categoryPath(), { signal });
  return data.map(toCategory);
}

/**
 * Creates an enabled category at the end of the list.
 * @throws CategoryValidationError when Catalog rejects a field, for example a taken slug
 */
export async function createAdminCategory(input: AdminCategoryInput): Promise<AdminCategoryDto> {
  const value = trimCategoryInput(input);
  const body = JSON.stringify({ name: { vi: value.name_vi, en: value.name_en }, slug: value.slug });
  try {
    const data = await identityDataRequest<AdminCategoryApiDto>(categoryPath(), { method: "POST", body });
    return toCategory(data);
  } catch (error) {
    throw toCategoryError(error);
  }
}

/**
 * Saves the names and slug of a category.
 * @throws CategoryValidationError when Catalog rejects a field, for example a taken slug
 */
export async function updateAdminCategory(id: string, input: AdminCategoryInput): Promise<AdminCategoryDto> {
  const value = trimCategoryInput(input);
  const body = JSON.stringify({ name: { vi: value.name_vi, en: value.name_en }, slug: value.slug });
  try {
    const data = await identityDataRequest<AdminCategoryApiDto>(categoryPath(id), { method: "PATCH", body });
    return toCategory(data);
  } catch (error) {
    throw toCategoryError(error);
  }
}

export async function setAdminCategoryActive(id: string, isActive: boolean): Promise<AdminCategoryDto> {
  const body = JSON.stringify({ active: isActive });
  const data = await identityDataRequest<AdminCategoryApiDto>(categoryPath(id), { method: "PATCH", body });
  return toCategory(data);
}

/**
 * Saves the full order; Catalog answers 409 when the ids no longer match the stored categories.
 * @param orderedIds every category id in the new display order
 */
export async function reorderAdminCategories(orderedIds: string[]): Promise<AdminCategoryDto[]> {
  const body = JSON.stringify({ categoryIds: orderedIds });
  const data = await identityDataRequest<AdminCategoryApiDto[]>(`${API_PATHS.adminCategories}/order`, {
    method: "PUT",
    body,
  });
  return data.map(toCategory);
}

/**
 * Cancelled outranks ended, then paused, like the buyer pages. Sold out is never reported: the
 * catalog does not own ticket inventory.
 */
function stateOf(status: EventStatus, salePaused: boolean, nextSessionStartsAt: string | null): FeaturedEventState {
  if (status === "CANCELLED") return "CANCELLED";
  if (status === "COMPLETED" || !nextSessionStartsAt) return "ENDED";
  if (salePaused) return "SALE_PAUSED";
  return "ON_SALE";
}

function toFeaturedEvent(dto: FeaturedEventApiDto): FeaturedEventDto {
  return {
    id: dto.eventId,
    slug: dto.slug,
    name: dto.name,
    banner_url: dto.bannerUrl,
    organizer_name: dto.organization.name,
    next_session_at: dto.nextSessionStartsAt,
    state: stateOf(dto.status, dto.salePaused, dto.nextSessionStartsAt),
    is_featured: true,
  };
}

/** Search results come from the public list, which has no organizer name. */
function toSearchResult(dto: PublicEventSummaryDto): FeaturedEventDto {
  return {
    id: dto.id,
    slug: dto.slug,
    name: { vi: dto.name.vi ?? dto.name.en ?? "", en: dto.name.en ?? dto.name.vi ?? "" },
    banner_url: dto.bannerUrl,
    organizer_name: null,
    next_session_at: dto.nextSessionStartsAt,
    state: stateOf(dto.status, dto.salePaused, dto.nextSessionStartsAt),
    // The public list follows pins with a short delay; the hook corrects it from the admin list.
    is_featured: dto.featured,
  };
}

/** Pinned events in display order, including cancelled and ended ones (TASK 16.1). */
export async function listFeaturedEvents(signal?: AbortSignal): Promise<FeaturedEventDto[]> {
  const data = await identityDataRequest<FeaturedEventApiDto[]>(API_PATHS.adminFeaturedEvents, { signal });
  return data.map(toFeaturedEvent);
}

/**
 * Published upcoming events matching `term` by name, from the public search (TASK 16.2). Only
 * published events can be pinned, which is exactly what the public list holds.
 */
export async function searchFeaturableEvents(term: string, signal?: AbortSignal): Promise<FeaturedEventDto[]> {
  const query = new URLSearchParams({ page: "0", size: String(SEARCH_LIMIT) });
  const keyword = term.trim();
  if (keyword) query.set("q", keyword);
  const { data } = await apiRequest<PublicEventPageDto>(`${API_PATHS.events}?${query}`, { signal });
  return data.content.map(toSearchResult);
}

/**
 * Pins an event at the end of the list.
 * @throws FeaturedEventError when Catalog refuses the event, with the reason the dialog shows
 */
export async function addFeaturedEvent(eventId: string): Promise<void> {
  const body = JSON.stringify({ eventId });
  try {
    await identityDataRequest<FeaturedEventApiDto>(API_PATHS.adminFeaturedEvents, { method: "POST", body });
  } catch (error) {
    const reason = error instanceof ApiError ? PIN_REJECTIONS[error.code] : undefined;
    throw reason ? new FeaturedEventError(reason) : error;
  }
}

export async function removeFeaturedEvent(eventId: string): Promise<void> {
  await identityDataRequest<null>(`${API_PATHS.adminFeaturedEvents}/${encodeURIComponent(eventId)}`, { method: "DELETE" });
}

/**
 * Saves the full order; Catalog answers 409 when the ids no longer match the pinned events.
 * @param orderedIds every pinned event id in the new display order
 */
export async function reorderFeaturedEvents(orderedIds: string[]): Promise<FeaturedEventDto[]> {
  const body = JSON.stringify({ eventIds: orderedIds });
  const data = await identityDataRequest<FeaturedEventApiDto[]>(`${API_PATHS.adminFeaturedEvents}/order`, {
    method: "PUT",
    body,
  });
  return data.map(toFeaturedEvent);
}

/* ==========================================================================
   Admin Sales Pause, Resume & Content Moderation Services (API 21-23)
   ========================================================================== */

/**
 * Normalizes content removal target strings to backend allowable fields:
 * "bannerUrl", "description", "rules", "faqs".
 */
export function normalizeContentRemovalTarget(target: string): ContentRemovalTargetField {
  const upper = target.toUpperCase();
  if (upper === "BANNER" || target === "bannerUrl" || target === "banner") {
    return "bannerUrl";
  }
  if (upper === "DESCRIPTION" || target === "description") {
    return "description";
  }
  if (upper === "RULES" || target === "rules") {
    return "rules";
  }
  if (upper === "FAQS" || target === "faqs") {
    return "faqs";
  }
  return target as ContentRemovalTargetField;
}

/**
 * Admin forces emergency sales pause on an event (API 21).
 */
export async function pauseAdminEventSales(
  eventId: string,
  reason: string,
): Promise<ApiResponse<SalesPauseStateResponseDto>> {
  return apiRequest<SalesPauseStateResponseDto>(
    API_PATHS.adminEventSalesPause(eventId),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reason.trim() }),
    },
  );
}

/**
 * Admin lifts sales pause on an event (API 22).
 */
export async function resumeAdminEventSales(
  eventId: string,
): Promise<ApiResponse<SalesPauseStateResponseDto>> {
  return apiRequest<SalesPauseStateResponseDto>(
    API_PATHS.adminEventSalesPause(eventId),
    {
      method: "DELETE",
    },
  );
}

/**
 * Admin removes violating content fields from an event (API 23).
 */
export async function removeAdminEventContent(
  eventId: string,
  targetFields: (ContentRemovalTargetField | string)[],
  reason: string,
): Promise<ApiResponse<ContentRemovalResponseDto>> {
  const normalizedTargets = Array.from(new Set(targetFields.map(normalizeContentRemovalTarget)));
  return apiRequest<ContentRemovalResponseDto>(
    API_PATHS.adminEventContentRemovals(eventId),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetFields: normalizedTargets,
        reason: reason.trim(),
      }),
    },
  );
}
