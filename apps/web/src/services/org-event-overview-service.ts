import { API_PATHS, IS_MOCK_API } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";
import { MOCK_OVERVIEW_COOKIE, mockGetOrgEventOverview } from "@/mocks/org-event-overview.mock";
import type { OrgEventOverviewDto } from "@/types/org-event-overview";

/** Loads the authorized event report. Gateway overview contract awaits backend implementation. */
export async function fetchOrgEventOverview(eventId: string, signal?: AbortSignal): Promise<OrgEventOverviewDto> {
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetOrgEventOverview(eventId), signal, readMockCookie(MOCK_OVERVIEW_COOKIE) === "loading" ? 8_000 : 300)
    : await apiRequest<OrgEventOverviewDto>(`${API_PATHS.orgEvents}/${encodeURIComponent(eventId)}/overview`, { signal });
  return response.data;
}
