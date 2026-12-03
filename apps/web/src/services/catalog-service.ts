import { localized } from "@/lib/i18n/localized-text";
import { API_PATHS, CATEGORY_PREVIEW_LIMIT, FEATURED_EVENTS_LIMIT, UPCOMING_EVENTS_PAGE_SIZE } from "@/config/api";
import { SEARCH_PAGE_SIZE, SUGGESTION_LIMIT } from "@/config/search";
import { VIETNAM_PROVINCES } from "@/config/vietnam-provinces";
import type { AppLocale } from "@/i18n/routing";
import { apiRequest } from "@/lib/api/client";
import type { PaginationMeta } from "@/lib/api/types";
import { resolveDateBounds } from "@/lib/search/date-range";
import type {
  Category,
  CategoryDto,
  City,
  CityDto,
  EventSummary,
  KeywordSuggestion,
  PublicEventPageDto,
  PublicEventSuggestionDto,
  PublicEventSummaryDto,
  PublicLocalizedTextDto,
} from "@/types/catalog";
import type { EventSearchCriteria, SearchFilters } from "@/types/search";

/** One page of localized events plus the standard pagination meta. */
export interface EventSummaryPage {
  items: EventSummary[];
  meta: PaginationMeta;
}

/** The current language, or the other one when the organizer left it empty. */
export function toLocalizedText(text: PublicLocalizedTextDto | null | undefined, locale: AppLocale): string {
  return localized(text, locale);
}

/** Sold out is not reported: the catalog does not own ticket inventory. */
function toPublicEventSummary(dto: PublicEventSummaryDto, locale: AppLocale): EventSummary {
  return {
    id: dto.id,
    slug: dto.slug,
    name: toLocalizedText(dto.name, locale),
    categoryName: toLocalizedText(dto.category?.name, locale),
    venueName: toLocalizedText(dto.venue.name, locale),
    cityName: toLocalizedText(dto.venue.city.name, locale),
    bannerUrl: dto.bannerUrl ?? "",
    minPrice: dto.minPrice,
    saleState: dto.salePaused ? "SALE_PAUSED" : "ON_SALE",
    nextSessionStartsAt: dto.nextSessionStartsAt,
    extraSessionCount: Math.max(dto.upcomingSessionCount - 1, 0),
  };
}

/**
 * Reads one page of `GET /api/v1/events`.
 * @param page 1-based page number used by the screens; the API counts from zero
 */
async function fetchPublicEventPage(params: {
  locale: AppLocale;
  query: URLSearchParams;
  page: number;
  pageSize: number;
  signal?: AbortSignal;
}): Promise<EventSummaryPage> {
  const { locale, query, page, pageSize, signal } = params;
  query.set("page", String(page - 1));
  query.set("size", String(pageSize));
  const { data } = await apiRequest<PublicEventPageDto>(`${API_PATHS.events}?${query}`, { signal });
  return {
    items: data.content.map((dto) => toPublicEventSummary(dto, locale)),
    meta: { total: data.totalElements, page, page_size: data.size, has_next: page < data.totalPages },
  };
}

function toCity(dto: CityDto, locale: AppLocale): City {
  return { code: dto.code, name: dto.name[locale] };
}

function toCategory(dto: Pick<CategoryDto, "id" | "slug" | "name">, locale: AppLocale): Category {
  return { id: dto.id, slug: dto.slug, name: dto.name[locale] };
}

/**
 * Active categories configured by the platform admin, in display order.
 * @throws ApiError when the request fails
 */
export async function fetchCategories(locale: AppLocale): Promise<Category[]> {
  const response = await apiRequest<Pick<CategoryDto, "id" | "slug" | "name">[]>(API_PATHS.categories);
  return response.data.map((dto) => toCategory(dto, locale));
}

/**
 * All 34 Vietnam provinces/municipalities an organizer can pick in the event creator (decision C1).
 */
export async function fetchCities(locale: AppLocale): Promise<City[]> {
  return VIETNAM_PROVINCES.map((dto) => toCity(dto, locale));
}

/**
 * Cities that have published upcoming events, for the buyer city picker.
 * @throws ApiError when the request fails
 */
export async function fetchEventCities(locale: AppLocale): Promise<City[]> {
  const response = await apiRequest<{ code: string; name: PublicLocalizedTextDto }[]>(API_PATHS.cities);
  return response.data.map((dto) => ({ code: dto.code, name: toLocalizedText(dto.name, locale) }));
}

/**
 * Events the platform admin marked as featured (`isFeatured`).
 * @throws ApiError when the request fails
 */
export async function fetchFeaturedEvents(locale: AppLocale): Promise<EventSummary[]> {
  const query = new URLSearchParams({ featured: "true" });
  return (await fetchPublicEventPage({ locale, query, page: 1, pageSize: FEATURED_EVENTS_LIMIT })).items;
}

/**
 * The next few upcoming events of one category, for its preview on the home page.
 * @param params.categorySlug `category.slug`, the same value the search page filters by
 * @throws ApiError when the request fails
 */
export async function fetchCategoryPreviewEvents(params: {
  locale: AppLocale;
  categorySlug: string;
}): Promise<EventSummary[]> {
  const { locale, categorySlug } = params;
  const query = new URLSearchParams({ upcoming: "true", sort: "nextSessionStartsAt", category: categorySlug });
  return (await fetchPublicEventPage({ locale, query, page: 1, pageSize: CATEGORY_PREVIEW_LIMIT })).items;
}

/**
 * Upcoming events ordered by their nearest session, optionally limited to one city.
 * @param params.cityCode `venue.city.code`, or null for every city
 * @param params.page 1-based page number
 * @throws ApiError when the request fails
 */
export async function fetchUpcomingEvents(params: {
  locale: AppLocale;
  cityCode: string | null;
  page: number;
}): Promise<EventSummaryPage> {
  const { locale, cityCode, page } = params;
  const query = new URLSearchParams({ upcoming: "true", sort: "nextSessionStartsAt" });
  if (cityCode) query.set("city", cityCode);
  return fetchPublicEventPage({ locale, query, page, pageSize: UPCOMING_EVENTS_PAGE_SIZE });
}

const SORT_FIELD: Record<SearchFilters["sort"], EventSearchCriteria["sort"]> = {
  date: "next_session_starts_at",
  price_asc: "min_price",
};

/** Translates the URL filters into the criteria sent to the gateway. */
function toSearchCriteria(filters: SearchFilters, now: Date): EventSearchCriteria {
  const { startsFrom, startsTo } = resolveDateBounds(filters, now);
  return {
    keyword: filters.keyword,
    cityCode: filters.cityCode,
    categorySlug: filters.categorySlug,
    startsFrom,
    startsTo,
    priceMin: filters.priceMin,
    priceMax: filters.priceMax,
    sort: SORT_FIELD[filters.sort],
  };
}

function toSearchParams(query: EventSearchCriteria): URLSearchParams {
  const params = new URLSearchParams({
    upcoming: "true",
    sort: query.sort === "min_price" ? "minPrice" : "nextSessionStartsAt",
  });
  if (query.keyword) params.set("q", query.keyword);
  if (query.cityCode) params.set("city", query.cityCode);
  if (query.categorySlug) params.set("category", query.categorySlug);
  if (query.startsFrom) params.set("startsFrom", query.startsFrom);
  if (query.startsTo) params.set("startsTo", query.startsTo);
  if (query.priceMin !== null) params.set("priceMin", String(query.priceMin));
  if (query.priceMax !== null) params.set("priceMax", String(query.priceMax));
  return params;
}

/**
 * Upcoming events matching the search filters (FR20), one page at a time.
 * @param params.filters filters read from the URL
 * @param params.page 1-based page number
 * @param params.signal cancels the request when a newer search replaces it
 * @param params.now reference instant for quick date ranges
 * @throws ApiError when the request fails; `AbortError` when cancelled
 */
export async function fetchSearchEvents(params: {
  locale: AppLocale;
  filters: SearchFilters;
  page: number;
  signal?: AbortSignal;
  now?: Date;
}): Promise<EventSummaryPage> {
  const { locale, filters, page, signal, now = new Date() } = params;
  const query = toSearchCriteria(filters, now);
  return fetchPublicEventPage({ locale, query: toSearchParams(query), page, pageSize: SEARCH_PAGE_SIZE, signal });
}

/**
 * Event names that match a partly typed keyword, for the suggestion list.
 * @param params.keyword normalized keyword, at least `SUGGESTION_MIN_LENGTH` characters
 * @param params.signal cancels the request when the buyer keeps typing
 * @throws ApiError when the request fails; `AbortError` when cancelled
 */
export async function fetchKeywordSuggestions(params: {
  locale: AppLocale;
  keyword: string;
  signal?: AbortSignal;
}): Promise<KeywordSuggestion[]> {
  const { locale, keyword, signal } = params;
  const query = new URLSearchParams({ q: keyword, limit: String(SUGGESTION_LIMIT) });
  const response = await apiRequest<PublicEventSuggestionDto[]>(`${API_PATHS.eventSuggestions}?${query}`, { signal });
  return response.data.map((dto) => ({ id: dto.id, text: toLocalizedText(dto.name, locale) }));
}
