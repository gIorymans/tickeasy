import { API_PATHS, FEATURED_EVENTS_LIMIT, IS_MOCK_API, UPCOMING_EVENTS_PAGE_SIZE } from "@/config/api";
import { SEARCH_PAGE_SIZE, SUGGESTION_LIMIT } from "@/config/search";
import type { AppLocale } from "@/i18n/routing";
import { apiRequest } from "@/lib/api/client";
import type { PaginationMeta } from "@/lib/api/types";
import { resolveDateBounds } from "@/lib/search/date-range";
import {
  mockGetCategories,
  mockGetCities,
  mockGetEventSuggestions,
  mockGetFeaturedEvents,
  mockGetUpcomingEvents,
  mockSearchEvents,
} from "@/mocks/catalog.mock";
import { withMockLatency } from "@/mocks/mock-utils";
import type {
  Category,
  CategoryDto,
  City,
  CityDto,
  EventSaleState,
  EventSuggestionDto,
  EventSummary,
  EventSummaryDto,
  KeywordSuggestion,
} from "@/types/catalog";
import type { EventSearchCriteria, SearchFilters } from "@/types/search";

/** One page of localized events plus the standard pagination meta. */
export interface EventSummaryPage {
  items: EventSummary[];
  meta: PaginationMeta;
}

/** Cancelled outranks paused, which outranks sold out: the most final state is shown. */
function toSaleState(dto: EventSummaryDto): EventSaleState {
  if (dto.status === "CANCELLED") return "CANCELLED";
  if (dto.is_sale_paused) return "SALE_PAUSED";
  if (dto.availability === "SOLD_OUT") return "SOLD_OUT";
  return "ON_SALE";
}

function toEventSummary(dto: EventSummaryDto, locale: AppLocale): EventSummary {
  return {
    id: dto.id,
    slug: dto.slug,
    name: dto.name[locale],
    categoryName: dto.category.name[locale],
    venueName: dto.venue.name[locale],
    cityName: dto.venue.city.name[locale],
    bannerUrl: dto.banner_url,
    minPrice: dto.min_price,
    saleState: toSaleState(dto),
    nextSessionStartsAt: dto.next_session?.starts_at ?? null,
    extraSessionCount: Math.max(dto.upcoming_session_count - 1, 0),
  };
}

function toCity(dto: CityDto, locale: AppLocale): City {
  return { code: dto.code, name: dto.name[locale] };
}

function toCategory(dto: CategoryDto, locale: AppLocale): Category {
  return { id: dto.id, slug: dto.slug, name: dto.name[locale] };
}

/**
 * Active categories configured by the platform admin, in display order.
 * @throws ApiError when the request fails
 */
export async function fetchCategories(locale: AppLocale): Promise<Category[]> {
  const response = IS_MOCK_API
    ? await withMockLatency(mockGetCategories)
    : await apiRequest<CategoryDto[]>(`${API_PATHS.categories}?active=true`);
  return response.data.map((dto) => toCategory(dto, locale));
}

/**
 * Cities that have published events, for the city picker.
 * @throws ApiError when the request fails
 */
export async function fetchCities(locale: AppLocale): Promise<City[]> {
  const response = IS_MOCK_API
    ? await withMockLatency(mockGetCities)
    : await apiRequest<CityDto[]>(API_PATHS.cities);
  return response.data.map((dto) => toCity(dto, locale));
}

/**
 * Events the platform admin marked as featured (`isFeatured`).
 * @throws ApiError when the request fails
 */
export async function fetchFeaturedEvents(locale: AppLocale): Promise<EventSummary[]> {
  const pageSize = FEATURED_EVENTS_LIMIT;
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetFeaturedEvents(pageSize))
    : await apiRequest<EventSummaryDto[], PaginationMeta>(
        `${API_PATHS.events}?featured=true&page=1&page_size=${pageSize}`,
      );
  return response.data.map((dto) => toEventSummary(dto, locale));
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
  const pageSize = UPCOMING_EVENTS_PAGE_SIZE;
  const query = new URLSearchParams({
    upcoming: "true",
    sort: "next_session_starts_at",
    page: String(page),
    page_size: String(pageSize),
  });
  if (cityCode) query.set("city", cityCode);

  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetUpcomingEvents(cityCode, page, pageSize))
    : await apiRequest<EventSummaryDto[], PaginationMeta>(`${API_PATHS.events}?${query}`);
  return {
    items: response.data.map((dto) => toEventSummary(dto, locale)),
    meta: response.meta,
  };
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

function toSearchParams(query: EventSearchCriteria, page: number, pageSize: number): URLSearchParams {
  const params = new URLSearchParams({
    upcoming: "true",
    sort: query.sort,
    page: String(page),
    page_size: String(pageSize),
  });
  if (query.keyword) params.set("q", query.keyword);
  if (query.cityCode) params.set("city", query.cityCode);
  if (query.categorySlug) params.set("category", query.categorySlug);
  if (query.startsFrom) params.set("starts_from", query.startsFrom);
  if (query.startsTo) params.set("starts_to", query.startsTo);
  if (query.priceMin !== null) params.set("price_min", String(query.priceMin));
  if (query.priceMax !== null) params.set("price_max", String(query.priceMax));
  return params;
}

/**
 * Upcoming events matching the search filters (FR20), one page at a time.
 * Assumed gateway contract: the list endpoint of the home page plus filter parameters;
 * the search API is not yet described in the architecture docs.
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
  const pageSize = SEARCH_PAGE_SIZE;
  const query = toSearchCriteria(filters, now);

  const response = IS_MOCK_API
    ? await withMockLatency(() => mockSearchEvents(query, page, pageSize), signal)
    : await apiRequest<EventSummaryDto[], PaginationMeta>(
        `${API_PATHS.events}?${toSearchParams(query, page, pageSize)}`,
        { signal },
      );
  return {
    items: response.data.map((dto) => toEventSummary(dto, locale)),
    meta: response.meta,
  };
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

  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetEventSuggestions(keyword, SUGGESTION_LIMIT), signal)
    : await apiRequest<EventSuggestionDto[]>(`${API_PATHS.eventSuggestions}?${query}`, { signal });
  return response.data.map((dto) => ({ id: dto.id, text: dto.name[locale] }));
}
