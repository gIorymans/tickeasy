import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type { ApiResponse, PaginationMeta } from "@/lib/api/types";
import type { CategoryDto, CityDto, EventSuggestionDto, EventSummaryDto } from "@/types/catalog";
import type { EventSearchCriteria } from "@/types/search";

/**
 * Forces a catalog scenario in mock mode so every home state can be reviewed.
 * Set `NEXT_PUBLIC_MOCK_CATALOG_SCENARIO` in `.env.local`, then restart the dev server:
 * - `empty`: no featured events, no categories, no upcoming events
 * - `error`: every catalog request fails
 * - `load-more-error`: the first upcoming page loads, the following pages fail
 */
type MockCatalogScenario = "default" | "empty" | "error" | "load-more-error";

function readScenario(): MockCatalogScenario {
  const value = process.env.NEXT_PUBLIC_MOCK_CATALOG_SCENARIO;
  if (value === "empty" || value === "error" || value === "load-more-error") return value;
  return "default";
}

/** Fails like the gateway would when the `error` scenario is on. */
export function failIfScenarioError(): void {
  if (readScenario() === "error") {
    throw new ApiError("CATALOG_UNAVAILABLE", "Mock catalog failure", 503);
  }
}

/** Mock banners are generated 16:9 images served from `public/mocks/events/<slug>.jpg`. */
export const MEDIA_BASE_URL = "/mocks/events";

export const CITIES: Record<"HCM" | "HN" | "DN" | "CT", CityDto> = {
  HCM: { code: "HCM", name: { vi: "TP. Hồ Chí Minh", en: "Ho Chi Minh City" } },
  HN: { code: "HN", name: { vi: "Hà Nội", en: "Hanoi" } },
  DN: { code: "DN", name: { vi: "Đà Nẵng", en: "Da Nang" } },
  CT: { code: "CT", name: { vi: "Cần Thơ", en: "Can Tho" } },
};

/** Shared with the admin categories mock (TASK 15), so a change there shows on buyer pages. */
export const CATEGORIES: CategoryDto[] = [
  { id: "6710a1f0c2b1a3d4e5f60001", slug: "am-nhac", name: { vi: "Âm nhạc", en: "Music" }, display_order: 1, is_active: true },
  { id: "6710a1f0c2b1a3d4e5f60002", slug: "san-khau", name: { vi: "Sân khấu", en: "Theatre" }, display_order: 2, is_active: true },
  { id: "6710a1f0c2b1a3d4e5f60003", slug: "the-thao", name: { vi: "Thể thao", en: "Sports" }, display_order: 3, is_active: true },
  { id: "6710a1f0c2b1a3d4e5f60004", slug: "hoi-thao", name: { vi: "Hội thảo", en: "Conferences" }, display_order: 4, is_active: true },
  { id: "6710a1f0c2b1a3d4e5f60005", slug: "trien-lam", name: { vi: "Triển lãm", en: "Exhibitions" }, display_order: 5, is_active: true },
  { id: "6710a1f0c2b1a3d4e5f60006", slug: "le-hoi", name: { vi: "Lễ hội", en: "Festivals" }, display_order: 6, is_active: true },
  { id: "6710a1f0c2b1a3d4e5f60007", slug: "hai-kich", name: { vi: "Hài kịch", en: "Comedy" }, display_order: 7, is_active: false },
];

function categoryRef(slug: string): EventSummaryDto["category"] {
  const category = CATEGORIES.find((item) => item.slug === slug);
  if (!category) throw new Error(`Unknown mock category ${slug}`);
  return { id: category.id, slug: category.slug, name: category.name };
}

interface MockEventInput {
  id: string;
  slug: string;
  name: EventSummaryDto["name"];
  categorySlug: string;
  venueName: EventSummaryDto["venue"]["name"];
  city: CityDto;
  minPrice: number;
  nextSessionStartsAt: string;
  upcomingSessionCount?: number;
  isFeatured?: boolean;
  status?: EventSummaryDto["status"];
  isSalePaused?: boolean;
  availability?: EventSummaryDto["availability"];
  /** False keeps one event without a banner so the neutral fallback block stays testable. */
  hasBanner?: boolean;
}

function buildEvent(input: MockEventInput): EventSummaryDto {
  return {
    id: input.id,
    slug: input.slug,
    name: input.name,
    category: categoryRef(input.categorySlug),
    venue: { name: input.venueName, city: input.city },
    banner_url: input.hasBanner === false ? "" : `${MEDIA_BASE_URL}/${input.slug}.jpg`,
    status: input.status ?? "PUBLISHED",
    is_sale_paused: input.isSalePaused ?? false,
    is_featured: input.isFeatured ?? false,
    min_price: input.minPrice,
    availability: input.availability ?? "AVAILABLE",
    next_session: { id: `${input.id}-s1`, starts_at: input.nextSessionStartsAt },
    upcoming_session_count: input.upcomingSessionCount ?? 1,
  };
}

/** Covers long names, many sessions, every sale state and prices from 50.000 ₫ to 10.000.000 ₫. */
const EVENTS: EventSummaryDto[] = [
  buildEvent({
    id: "6711b2e0d3c2b4e5f6070001",
    slug: "dem-nhac-trinh-cong-son-2026",
    name: { vi: "Đêm nhạc Trịnh Công Sơn - Hát cho quê hương Việt Nam", en: "Trinh Cong Son night - Songs for Vietnam" },
    categorySlug: "am-nhac",
    venueName: { vi: "Nhà hát Thành phố", en: "Saigon Opera House" },
    city: CITIES.HCM,
    minPrice: 350_000,
    nextSessionStartsAt: "2026-10-18T12:30:00Z",
    upcomingSessionCount: 3,
    isFeatured: true,
  }),
  buildEvent({
    id: "6711b2e0d3c2b4e5f6070002",
    slug: "giai-chay-dem-ha-noi-2026",
    name: { vi: "Giải chạy đêm Hà Nội 2026", en: "Hanoi Night Run 2026" },
    categorySlug: "the-thao",
    venueName: { vi: "Hồ Hoàn Kiếm", en: "Hoan Kiem Lake" },
    city: CITIES.HN,
    minPrice: 50_000,
    nextSessionStartsAt: "2026-10-18T13:00:00Z",
  }),
  buildEvent({
    id: "6711b2e0d3c2b4e5f6070003",
    slug: "liveshow-ky-niem-20-nam-ca-hat",
    name: {
      vi: "Liveshow kỷ niệm 20 năm ca hát cùng những người bạn đồng hành và dàn nhạc giao hưởng trẻ thành phố Hồ Chí Minh mùa thu",
      en: "Twentieth anniversary live show with long-time friends and the Ho Chi Minh City young symphony orchestra, autumn edition",
    },
    categorySlug: "am-nhac",
    venueName: { vi: "Trung tâm Hội nghị và Triển lãm Sài Gòn Riverside Palace", en: "Saigon Riverside Palace Convention Centre" },
    city: CITIES.HCM,
    minPrice: 10_000_000,
    nextSessionStartsAt: "2026-11-21T12:00:00Z",
    isFeatured: true,
  }),
  buildEvent({
    id: "6711b2e0d3c2b4e5f6070004",
    slug: "kich-noi-tieng-chuong-chieu",
    name: { vi: "Kịch nói: Tiếng chuông chiều", en: "Play: The evening bell" },
    categorySlug: "san-khau",
    venueName: { vi: "Nhà hát Kịch Hà Nội", en: "Hanoi Drama Theatre" },
    city: CITIES.HN,
    minPrice: 200_000,
    nextSessionStartsAt: "2026-10-20T12:30:00Z",
    upcomingSessionCount: 12,
    availability: "SOLD_OUT",
  }),
  buildEvent({
    id: "6711b2e0d3c2b4e5f6070005",
    slug: "hoi-thao-chuyen-doi-so-mien-trung",
    name: { vi: "Hội thảo chuyển đổi số miền Trung", en: "Central Vietnam digital transformation forum" },
    categorySlug: "hoi-thao",
    venueName: { vi: "Cung Hội nghị Quốc tế Ariyana", en: "Ariyana Convention Centre" },
    city: CITIES.DN,
    minPrice: 500_000,
    nextSessionStartsAt: "2026-10-21T01:30:00Z",
    isSalePaused: true,
  }),
  buildEvent({
    id: "6711b2e0d3c2b4e5f6070006",
    slug: "le-hoi-am-thuc-pho-co",
    name: { vi: "Lễ hội ẩm thực phố cổ", en: "Old Quarter food festival" },
    categorySlug: "le-hoi",
    venueName: { vi: "Phố đi bộ Hồ Gươm", en: "Hoan Kiem walking street" },
    city: CITIES.HN,
    minPrice: 80_000,
    nextSessionStartsAt: "2026-10-21T10:00:00Z",
    upcomingSessionCount: 4,
    status: "CANCELLED",
  }),
  buildEvent({
    id: "6711b2e0d3c2b4e5f6070007",
    slug: "trien-lam-anh-di-san-hoi-an",
    name: { vi: "Triển lãm ảnh Di sản Hội An", en: "Hoi An heritage photo exhibition" },
    categorySlug: "trien-lam",
    venueName: { vi: "Bảo tàng Đà Nẵng", en: "Da Nang Museum" },
    city: CITIES.DN,
    // The child ticket is free (event-detail mock).
    minPrice: 0,
    nextSessionStartsAt: "2026-10-23T02:00:00Z",
    upcomingSessionCount: 20,
    isFeatured: true,
  }),
  buildEvent({
    id: "6711b2e0d3c2b4e5f6070008",
    slug: "concert-rock-mua-thu",
    name: { vi: "Concert rock mùa thu", en: "Autumn rock concert" },
    categorySlug: "am-nhac",
    venueName: { vi: "Sân vận động Quân khu 7", en: "Military Zone 7 Stadium" },
    city: CITIES.HCM,
    minPrice: 650_000,
    nextSessionStartsAt: "2026-10-24T12:00:00Z",
  }),
  buildEvent({
    id: "6711b2e0d3c2b4e5f6070009",
    slug: "vong-chung-ket-bong-ro-quoc-gia",
    name: { vi: "Vòng chung kết bóng rổ quốc gia", en: "National basketball finals" },
    categorySlug: "the-thao",
    venueName: { vi: "Nhà thi đấu Phú Thọ", en: "Phu Tho Indoor Stadium" },
    city: CITIES.HCM,
    minPrice: 150_000,
    nextSessionStartsAt: "2026-10-24T11:00:00Z",
    upcomingSessionCount: 2,
    isFeatured: true,
  }),
  buildEvent({
    id: "6711b2e0d3c2b4e5f6070010",
    slug: "nhac-kich-chuyen-tinh-ben-song-han",
    name: { vi: "Nhạc kịch Chuyện tình bên sông Hàn", en: "Musical: A love story by the Han River" },
    categorySlug: "san-khau",
    venueName: { vi: "Nhà hát Trưng Vương", en: "Trung Vuong Theatre" },
    city: CITIES.DN,
    minPrice: 300_000,
    nextSessionStartsAt: "2026-10-25T12:30:00Z",
  }),
  buildEvent({
    id: "6711b2e0d3c2b4e5f6070011",
    slug: "dem-jazz-ho-tay",
    name: { vi: "Đêm jazz Hồ Tây", en: "West Lake jazz night" },
    categorySlug: "am-nhac",
    venueName: { vi: "Nhà hát Lớn Hà Nội", en: "Hanoi Opera House" },
    city: CITIES.HN,
    minPrice: 450_000,
    nextSessionStartsAt: "2026-10-30T13:00:00Z",
  }),
  buildEvent({
    id: "6711b2e0d3c2b4e5f6070012",
    slug: "hoi-nghi-khoi-nghiep-sai-gon",
    name: { vi: "Hội nghị khởi nghiệp Sài Gòn", en: "Saigon startup summit" },
    categorySlug: "hoi-thao",
    venueName: { vi: "Trung tâm Hội nghị GEM Center", en: "GEM Center" },
    city: CITIES.HCM,
    minPrice: 990_000,
    nextSessionStartsAt: "2026-11-02T01:00:00Z",
  }),
  buildEvent({
    id: "6711b2e0d3c2b4e5f6070013",
    slug: "le-hoi-phao-hoa-quoc-te-da-nang",
    name: { vi: "Lễ hội pháo hoa quốc tế Đà Nẵng", en: "Da Nang international fireworks festival" },
    categorySlug: "le-hoi",
    venueName: { vi: "Bờ sông Hàn", en: "Han River bank" },
    city: CITIES.DN,
    minPrice: 1_500_000,
    nextSessionStartsAt: "2026-11-07T12:00:00Z",
    upcomingSessionCount: 2,
  }),
  buildEvent({
    id: "6711b2e0d3c2b4e5f6070014",
    slug: "dem-nhac-acoustic-cuoi-tuan",
    name: { vi: "Đêm nhạc acoustic cuối tuần", en: "Weekend acoustic night" },
    categorySlug: "am-nhac",
    venueName: { vi: "Phòng trà Không Tên", en: "Khong Ten tea room" },
    city: CITIES.HCM,
    minPrice: 250_000,
    nextSessionStartsAt: "2026-11-08T13:00:00Z",
    hasBanner: false,
  }),
];

/** Summary of one mock event, so the detail mock stays consistent with the lists. */
/** Events of one category, for the event count of the admin categories screen. */
export function countMockEventsInCategory(slug: string): number {
  return EVENTS.filter((event) => event.category.slug === slug).length;
}

/** Every event of the catalog mock, shared with the admin featured events mock (TASK 16). */
export function listMockEventSummaries(): EventSummaryDto[] {
  return EVENTS;
}

export function findMockEventSummary(slug: string): EventSummaryDto | undefined {
  return EVENTS.find((event) => event.slug === slug);
}

/** Slugs of every mock event in the lists. */
export function listMockEventSlugs(): string[] {
  return EVENTS.map((event) => event.slug);
}

function paginate<T>(items: T[], page: number, pageSize: number): ApiResponse<T[], PaginationMeta> {
  const start = (page - 1) * pageSize;
  return {
    data: items.slice(start, start + pageSize),
    meta: { total: items.length, page, page_size: pageSize, has_next: start + pageSize < items.length },
  };
}

/** Mock of `GET /api/v1/categories?active=true`. */
export function mockGetCategories(): ApiResponse<CategoryDto[]> {
  failIfScenarioError();
  if (readScenario() === "empty") return { data: [], meta: {} };
  const active = CATEGORIES.filter((item) => item.is_active).sort(
    (a, b) => a.display_order - b.display_order,
  );
  return { data: active, meta: {} };
}

/** Mock of `GET /api/v1/cities`. */
export function mockGetCities(): ApiResponse<CityDto[]> {
  failIfScenarioError();
  return { data: Object.values(CITIES), meta: {} };
}

/** Mock of `GET /api/v1/events?featured=true&page=1&page_size=`. */
export function mockGetFeaturedEvents(pageSize: number): ApiResponse<EventSummaryDto[], PaginationMeta> {
  failIfScenarioError();
  const featured = readScenario() === "empty" ? [] : EVENTS.filter((item) => item.is_featured);
  return paginate(featured, 1, pageSize);
}

/** Mock of `GET /api/v1/events?upcoming=true&city=&sort=next_session_starts_at&page=&page_size=`. */
export function mockGetUpcomingEvents(
  cityCode: string | null,
  page: number,
  pageSize: number,
): ApiResponse<EventSummaryDto[], PaginationMeta> {
  failIfScenarioError();
  const scenario = readScenario();
  if (scenario === "load-more-error" && page > 1) {
    throw new ApiError(API_ERROR_CODES.network, "Mock load-more failure", 0);
  }
  const upcoming =
    scenario === "empty"
      ? []
      : EVENTS.filter(
          (item) => item.next_session !== null && (cityCode === null || item.venue.city.code === cityCode),
        ).sort((a, b) =>
          (a.next_session?.starts_at ?? "").localeCompare(b.next_session?.starts_at ?? ""),
        );
  return paginate(upcoming, page, pageSize);
}


/** Accent- and case-insensitive form, so "trinh" matches "Trịnh". */
function foldText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

function matchesKeyword(event: EventSummaryDto, keyword: string): boolean {
  if (!keyword) return true;
  const needle = foldText(keyword);
  return [event.name.vi, event.name.en, event.venue.name.vi, event.venue.name.en].some((text) =>
    foldText(text).includes(needle),
  );
}

/**
 * Mock of `GET /api/v1/events?upcoming=true&q=&city=&category=&starts_from=&starts_to=
 * &price_min=&price_max=&sort=&page=&page_size=`. The date bounds are matched against the
 * nearest session only, because the list payload carries no other session.
 */
export function mockSearchEvents(
  query: EventSearchCriteria,
  page: number,
  pageSize: number,
): ApiResponse<EventSummaryDto[], PaginationMeta> {
  failIfScenarioError();
  const scenario = readScenario();
  if (scenario === "load-more-error" && page > 1) {
    throw new ApiError(API_ERROR_CODES.network, "Mock load-more failure", 0);
  }
  if (scenario === "empty") return paginate([], page, pageSize);

  const matches = EVENTS.filter((event) => {
    const startsAt = event.next_session?.starts_at;
    if (!startsAt) return false;
    if (query.startsFrom && Date.parse(startsAt) < Date.parse(query.startsFrom)) return false;
    if (query.startsTo && Date.parse(startsAt) > Date.parse(query.startsTo)) return false;
    if (query.cityCode && event.venue.city.code !== query.cityCode) return false;
    if (query.categorySlug && event.category.slug !== query.categorySlug) return false;
    if (query.priceMin !== null && event.min_price < query.priceMin) return false;
    if (query.priceMax !== null && event.min_price > query.priceMax) return false;
    return matchesKeyword(event, query.keyword);
  });

  const byDate = (a: EventSummaryDto, b: EventSummaryDto) =>
    (a.next_session?.starts_at ?? "").localeCompare(b.next_session?.starts_at ?? "");
  matches.sort(
    query.sort === "min_price" ? (a, b) => a.min_price - b.min_price || byDate(a, b) : byDate,
  );
  return paginate(matches, page, pageSize);
}

/** Mock of `GET /api/v1/events/suggestions?q=&limit=`. */
export function mockGetEventSuggestions(
  keyword: string,
  limit: number,
): ApiResponse<EventSuggestionDto[]> {
  failIfScenarioError();
  if (readScenario() === "empty") return { data: [], meta: {} };
  const needle = foldText(keyword);
  const data = EVENTS.filter(
    (event) =>
      event.next_session !== null &&
      (foldText(event.name.vi).includes(needle) || foldText(event.name.en).includes(needle)),
  )
    .slice(0, limit)
    .map((event) => ({ id: event.id, name: event.name }));
  return { data, meta: {} };
}
