import { API_PATHS, FEATURED_EVENTS_LIMIT, IS_MOCK_API, UPCOMING_EVENTS_PAGE_SIZE } from "@/config/api";
import type { AppLocale } from "@/i18n/routing";
import { apiRequest } from "@/lib/api/client";
import type { PaginationMeta } from "@/lib/api/types";
import {
  mockGetCategories,
  mockGetCities,
  mockGetFeaturedEvents,
  mockGetUpcomingEvents,
} from "@/mocks/catalog.mock";
import { withMockLatency } from "@/mocks/mock-utils";
import type {
  Category,
  CategoryDto,
  City,
  CityDto,
  EventSaleState,
  EventSummary,
  EventSummaryDto,
} from "@/types/catalog";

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
