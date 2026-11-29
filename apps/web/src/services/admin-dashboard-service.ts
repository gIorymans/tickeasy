import { API_PATHS } from "@/config/api";
import type { DayRange } from "@/lib/admin/dashboard-period";
import { toDashboardOverview } from "@/lib/admin/dashboard-map";
import { apiRequest } from "@/lib/api/client";
import { readContract } from "@/lib/api/contract";
import type { DashboardOverviewDto } from "@/types/admin";
import {
  dashboardGmvApiSchema,
  dashboardSummaryApiSchema,
  dashboardTopEventsApiSchema,
} from "@/types/admin-api";

const TOP_EVENTS_LIMIT = 10;

export async function loadAdminDashboard(
  range: DayRange,
  signal?: AbortSignal,
): Promise<DashboardOverviewDto> {
  const query = `from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`;
  const [summaryResponse, gmvResponse, topEventsResponse] = await Promise.all([
    apiRequest<unknown>(`${API_PATHS.adminDashboardSummary}?${query}`, { signal }),
    apiRequest<unknown>(`${API_PATHS.adminDashboardGmv}?${query}`, { signal }),
    apiRequest<unknown>(
      `${API_PATHS.adminDashboardTopEvents}?${query}&limit=${TOP_EVENTS_LIMIT}&sortBy=gmv`,
      { signal },
    ),
  ]);
  const summary = readContract(dashboardSummaryApiSchema, summaryResponse.data, "dashboard-summary");
  const gmv = readContract(dashboardGmvApiSchema, gmvResponse.data, "dashboard-gmv");
  const topEvents = readContract(
    dashboardTopEventsApiSchema,
    topEventsResponse.data,
    "dashboard-top-events",
  );
  return toDashboardOverview(summary, gmv, topEvents);
}
