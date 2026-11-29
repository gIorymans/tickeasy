import { API_PATHS } from "@/config/api";
import { DASHBOARD_DAILY_MAX_DAYS, type DayRange } from "@/lib/admin/dashboard-period";
import { apiRequest } from "@/lib/api/client";
import { fetchOrganization } from "@/services/admin-organization-service";
import type { DashboardGmvPointDto, DashboardOverviewDto } from "@/types/admin";

/** Events listed in the top events table (TASK 20.3). */
const TOP_EVENT_LIMIT = 10;

/** Figures of one period in Analytics' `AdminDashboardSummaryResponse.PeriodMetrics`. */
interface PeriodMetricsApiDto {
  gmv: number;
  platformFeeRevenue: number;
  totalOrders: number;
  ticketsSold: number;
  ticketsRefunded: number;
}

interface DashboardSummaryApiDto {
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  currency: string;
  current: PeriodMetricsApiDto;
  previous: PeriodMetricsApiDto;
}

interface GmvDailyPointApiDto {
  date: string;
  previousDate: string;
  gmv: number;
  previousGmv: number;
}

interface DashboardGmvApiDto {
  points: GmvDailyPointApiDto[];
}

interface TopEventApiDto {
  eventId: string;
  organizationId: string;
  eventNameVi: string | null;
  eventNameEn: string | null;
  gmv: number;
  ticketsSold: number;
  platformFeeAmount: number;
}

interface DashboardTopEventsApiDto {
  items: TopEventApiDto[];
}

/** Daily points as they are, or summed by 7 days once the period is too long for a daily line. */
function bucketPoints(points: GmvDailyPointApiDto[]): { bucket: "DAY" | "WEEK"; series: DashboardGmvPointDto[] } {
  const size = points.length > DASHBOARD_DAILY_MAX_DAYS ? 7 : 1;
  const series: DashboardGmvPointDto[] = [];
  for (let start = 0; start < points.length; start += size) {
    const group = points.slice(start, start + size);
    const first = group[0];
    if (!first) continue;
    series.push({
      date: first.date,
      previous_date: first.previousDate,
      gmv: group.reduce((total, point) => total + point.gmv, 0),
      previous_gmv: group.reduce((total, point) => total + point.previousGmv, 0),
    });
  }
  return { bucket: size === 1 ? "DAY" : "WEEK", series };
}

/**
 * Display names of the organizations behind the top events, read from Identity one by one (Analytics
 * only knows their ids). A name that cannot be read stays null instead of failing the dashboard.
 */
async function organizationNames(ids: string[], signal?: AbortSignal): Promise<Map<string, string | null>> {
  const unique = [...new Set(ids)];
  const names = await Promise.all(
    unique.map(async (id) => {
      try {
        const organization = await fetchOrganization(id, signal);
        return [id, organization ? organization.display_name || organization.legal_name : null] as const;
      } catch (error) {
        if (signal?.aborted) throw error;
        return [id, null] as const;
      }
    }),
  );
  return new Map(names);
}

/**
 * Figures, GMV line and top events of a period from Analytics (`GET /api/v1/admin/dashboard/summary`,
 * `/gmv`, `/top-events`). The previous period is the one Analytics compares against.
 * @param range inclusive days, yyyy-MM-dd in the venue time zone
 * @throws ApiError when any of the three calls fails
 */
export async function fetchDashboardOverview(range: DayRange, signal?: AbortSignal): Promise<DashboardOverviewDto> {
  const query = new URLSearchParams({ from: range.from, to: range.to });
  const topQuery = new URLSearchParams({ from: range.from, to: range.to, limit: String(TOP_EVENT_LIMIT), sortBy: "gmv" });
  const [summary, gmv, top] = await Promise.all([
    apiRequest<DashboardSummaryApiDto>(`${API_PATHS.adminDashboard}/summary?${query}`, { signal }),
    apiRequest<DashboardGmvApiDto>(`${API_PATHS.adminDashboard}/gmv?${query}`, { signal }),
    apiRequest<DashboardTopEventsApiDto>(`${API_PATHS.adminDashboard}/top-events?${topQuery}`, { signal }),
  ]);
  const { current, previous } = summary.data;
  const names = await organizationNames(top.data.items.map((item) => item.organizationId), signal);
  const pair = (pick: (metrics: PeriodMetricsApiDto) => number) => ({ current: pick(current), previous: pick(previous) });
  return {
    range: { from: summary.data.from, to: summary.data.to },
    previous_range: { from: summary.data.previousFrom, to: summary.data.previousTo },
    ...bucketPoints(gmv.data.points),
    metrics: {
      gmv: pair((metrics) => metrics.gmv),
      // Analytics has no figure for these two yet; the screen shows them empty.
      active_organizations: null,
      events_on_sale: null,
      tickets_sold: pair((metrics) => metrics.ticketsSold),
      platform_fee_revenue: pair((metrics) => metrics.platformFeeRevenue),
      tickets_refunded: pair((metrics) => metrics.ticketsRefunded),
    },
    top_events: top.data.items.map((item) => ({
      id: item.eventId,
      name: { vi: item.eventNameVi ?? item.eventNameEn ?? item.eventId, en: item.eventNameEn ?? item.eventNameVi ?? item.eventId },
      organization_name: names.get(item.organizationId) ?? null,
      gmv: item.gmv,
      tickets_sold: item.ticketsSold,
      platform_fee: item.platformFeeAmount,
    })),
  };
}
