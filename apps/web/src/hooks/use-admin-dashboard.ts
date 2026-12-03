"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { DayRange } from "@/lib/admin/dashboard-period";
import { fetchDashboardOverview } from "@/services/admin-dashboard-service";
import type { DashboardPeriod } from "@/types/admin";
import { QUERY_KEYS } from "./query-keys";
import { retryOnServerError } from "./use-org-membership";

/**
 * Figures, GMV line and top events of a period (TASK 20), from Analytics.
 * The previous period's figures stay on screen while another period loads, so the layout does not jump.
 * @param range null while a custom range is incomplete; nothing is fetched then
 */
export function useDashboardOverview(period: DashboardPeriod, range: DayRange | null) {
  return useQuery({
    queryKey: QUERY_KEYS.adminDashboard(period, range?.from ?? "", range?.to ?? ""),
    queryFn: async ({ signal }) => {
      if (!range) throw new Error("No period");
      return fetchDashboardOverview(range, signal);
    },
    enabled: range !== null,
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}
