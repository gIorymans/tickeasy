import { API_PATHS } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import type { SpringPageDto } from "@/lib/api/types";
import { fetchOrganization } from "@/services/admin-organization-service";

/**
 * Sale state of an approved event: `UPCOMING` before its sale opens (Catalog `APPROVED`), then
 * `ON_SALE`, or `SALE_PAUSED` when the organizer, a refund or a suspension paused sales.
 */
export type AdminEventSaleState = "ON_SALE" | "UPCOMING" | "SALE_PAUSED";

/** Tab order on the screen; `ON_SALE` is the default tab. */
export const ADMIN_EVENT_SALE_STATES: readonly AdminEventSaleState[] = ["ON_SALE", "UPCOMING", "SALE_PAUSED"];

interface LocalizedTextApiDto {
  vi: string | null;
  en: string | null;
}

/** Catalog `AdminEventSummaryResponse`, one row of `GET /api/v1/admin/events`. */
interface AdminEventApiDto {
  id: string;
  slug: string;
  orgId: string;
  name: LocalizedTextApiDto | null;
  categoryName: LocalizedTextApiDto | null;
  venueName: LocalizedTextApiDto | null;
  cityName: LocalizedTextApiDto | null;
  bannerUrl: string | null;
  saleState: AdminEventSaleState;
  saleStartAt: string | null;
  saleEndAt: string | null;
  pausedAt: string | null;
  pauseReason: string | null;
  featured: boolean;
  minPrice: number | null;
  maxPrice: number | null;
  currency: string;
  feeRateBp: number | null;
  firstApprovedAt: string | null;
  nextSessionStartsAt: string | null;
  upcomingSessionCount: number;
  sessionCount: number;
}

/** One approved event on the admin "Sự kiện đang bán" screen. */
export interface AdminEventRow {
  id: string;
  slug: string;
  name: LocalizedTextApiDto;
  organizationId: string;
  /** Null when Identity could not name the organization. */
  organizationName: string | null;
  categoryName: LocalizedTextApiDto | null;
  cityName: LocalizedTextApiDto | null;
  venueName: LocalizedTextApiDto | null;
  saleState: AdminEventSaleState;
  saleStartAt: string | null;
  saleEndAt: string | null;
  pausedAt: string | null;
  pauseReason: string | null;
  minPrice: number | null;
  maxPrice: number | null;
  nextSessionStartsAt: string | null;
  upcomingSessionCount: number;
}

export interface AdminEventListQuery {
  saleState: AdminEventSaleState;
  keyword: string;
  /** 1-based. */
  page: number;
  pageSize: number;
}

export interface AdminEventListPayload {
  items: AdminEventRow[];
  total: number;
  countsBySaleState: Record<AdminEventSaleState, number>;
}

function params(saleState: AdminEventSaleState, keyword: string, page: number, size: number): URLSearchParams {
  const query = new URLSearchParams({ saleState, page: String(page), size: String(size) });
  const term = keyword.trim();
  if (term) query.set("q", term);
  return query;
}

/** Organization names for one page, read from Identity once per organization; a failed read stays null. */
async function organizationNames(ids: string[], signal?: AbortSignal): Promise<Map<string, string | null>> {
  const entries = await Promise.all(
    [...new Set(ids)].map(async (id) => {
      try {
        const organization = await fetchOrganization(id, signal);
        return [id, organization ? organization.display_name || organization.legal_name : null] as const;
      } catch (error) {
        if (signal?.aborted) throw error;
        return [id, null] as const;
      }
    }),
  );
  return new Map(entries);
}

/**
 * One page of approved events in one sale state with the count of every tab (Catalog
 * `GET /api/v1/admin/events`; each tab is counted with a one-row page). Upcoming events come with
 * the sale opening soonest first, the others with the sale closing soonest first.
 * @throws ApiError when Catalog fails
 */
export async function listAdminEvents(query: AdminEventListQuery, signal?: AbortSignal): Promise<AdminEventListPayload> {
  const page = Math.max(0, query.page - 1);
  const [current, ...counts] = await Promise.all([
    apiRequest<SpringPageDto<AdminEventApiDto>>(
      `${API_PATHS.adminEvents}?${params(query.saleState, query.keyword, page, query.pageSize)}`,
      { signal },
    ),
    ...ADMIN_EVENT_SALE_STATES.map((state) =>
      apiRequest<SpringPageDto<AdminEventApiDto>>(`${API_PATHS.adminEvents}?${params(state, query.keyword, 0, 1)}`, { signal }),
    ),
  ]);
  const names = await organizationNames(current.data.content.map((event) => event.orgId), signal);
  const countsBySaleState = Object.fromEntries(
    ADMIN_EVENT_SALE_STATES.map((state, index) => [state, counts[index]?.data.totalElements ?? 0]),
  ) as Record<AdminEventSaleState, number>;
  return {
    items: current.data.content.map((event) => ({
      id: event.id,
      slug: event.slug,
      name: event.name ?? { vi: null, en: null },
      organizationId: event.orgId,
      organizationName: names.get(event.orgId) ?? null,
      categoryName: event.categoryName,
      cityName: event.cityName,
      venueName: event.venueName,
      saleState: event.saleState,
      saleStartAt: event.saleStartAt,
      saleEndAt: event.saleEndAt,
      pausedAt: event.pausedAt,
      pauseReason: event.pauseReason,
      minPrice: event.minPrice,
      maxPrice: event.maxPrice,
      nextSessionStartsAt: event.nextSessionStartsAt,
      upcomingSessionCount: event.upcomingSessionCount,
    })),
    total: current.data.totalElements,
    countsBySaleState,
  };
}
