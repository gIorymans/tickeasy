import { localized } from "@/lib/i18n/localized-text";
import { API_PATHS, CATEGORY_PREVIEW_LIMIT, FEATURED_EVENTS_LIMIT, isMockApiDomain, UPCOMING_EVENTS_PAGE_SIZE } from "@/config/api";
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
    name: localized(dto.name, locale),
    categoryName: localized(dto.category.name, locale),
    venueName: localized(dto.venue.name, locale),
    cityName: localized(dto.venue.city.name, locale),
    bannerUrl: dto.banner_url,
    minPrice: dto.min_price,
    saleState: toSaleState(dto),
    nextSessionStartsAt: dto.next_session?.starts_at ?? null,
    extraSessionCount: Math.max(dto.upcoming_session_count - 1, 0),
  };
}

/** True while the public event APIs are simulated, with no request to the gateway. */
const IS_PUBLIC_EVENTS_MOCKED = isMockApiDomain("public-events");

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
  const response = isMockApiDomain("categories")
    ? await withMockLatency(mockGetCategories)
    : await apiRequest<Pick<CategoryDto, "id" | "slug" | "name">[]>(API_PATHS.categories);
  return response.data.map((dto) => toCategory(dto, locale));
}

/**
 * Every city an organizer can pick in the event creator. The gateway has no such list yet: its
 * `cities` endpoint only answers cities that already have events (see {@link fetchEventCities}).
 * @throws ApiError when the request fails
 */
export async function fetchCities(locale: AppLocale): Promise<City[]> {
  const response = await withMockLatency(mockGetCities);
  return response.data.map((dto) => toCity(dto, locale));
}

/**
 * Cities that have published upcoming events, for the buyer city picker.
 * @throws ApiError when the request fails
 */
export async function fetchEventCities(locale: AppLocale): Promise<City[]> {
  if (IS_PUBLIC_EVENTS_MOCKED) return fetchCities(locale);
  const response = await apiRequest<{ code: string; name: PublicLocalizedTextDto }[]>(API_PATHS.cities);
  return response.data.map((dto) => ({ code: dto.code, name: toLocalizedText(dto.name, locale) }));
}

/**
 * Events the platform admin marked as featured (`isFeatured`).
 * @throws ApiError when the request fails
 */
export async function fetchFeaturedEvents(locale: AppLocale): Promise<EventSummary[]> {
  const pageSize = FEATURED_EVENTS_LIMIT;
  if (!IS_PUBLIC_EVENTS_MOCKED) {
    const query = new URLSearchParams({ featured: "true" });
    return (await fetchPublicEventPage({ locale, query, page: 1, pageSize })).items;
  }
  const response = await withMockLatency(() => mockGetFeaturedEvents(pageSize));
  return response.data.map((dto) => toEventSummary(dto, locale));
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
  const pageSize = CATEGORY_PREVIEW_LIMIT;
  if (!IS_PUBLIC_EVENTS_MOCKED) {
    const query = new URLSearchParams({ upcoming: "true", sort: "nextSessionStartsAt", category: categorySlug });
    return (await fetchPublicEventPage({ locale, query, page: 1, pageSize })).items;
  }
  const criteria: EventSearchCriteria = {
    keyword: "",
    cityCode: null,
    categorySlug,
    startsFrom: null,
    startsTo: null,
    priceMin: null,
    priceMax: null,
    sort: "next_session_starts_at",
  };
  const response = await withMockLatency(() => mockSearchEvents(criteria, 1, pageSize));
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
  if (!IS_PUBLIC_EVENTS_MOCKED) {
    const query = new URLSearchParams({ upcoming: "true", sort: "nextSessionStartsAt" });
    if (cityCode) query.set("city", cityCode);
    return fetchPublicEventPage({ locale, query, page, pageSize });
  }

  const response = await withMockLatency(() => mockGetUpcomingEvents(cityCode, page, pageSize));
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
  const pageSize = SEARCH_PAGE_SIZE;
  const query = toSearchCriteria(filters, now);

  if (!IS_PUBLIC_EVENTS_MOCKED) {
    return fetchPublicEventPage({ locale, query: toSearchParams(query), page, pageSize, signal });
  }

  const response = await withMockLatency(() => mockSearchEvents(query, page, pageSize), signal);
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

  if (!IS_PUBLIC_EVENTS_MOCKED) {
    const response = await apiRequest<PublicEventSuggestionDto[]>(`${API_PATHS.eventSuggestions}?${query}`, { signal });
    return response.data.map((dto) => ({ id: dto.id, text: toLocalizedText(dto.name, locale) }));
  }
  const response = await withMockLatency(() => mockGetEventSuggestions(keyword, SUGGESTION_LIMIT), signal);
  return response.data.map((dto: EventSuggestionDto) => ({ id: dto.id, text: localized(dto.name, locale) }));
}
