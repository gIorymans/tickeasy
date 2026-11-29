import { API_PATHS, isMockApiDomain } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import { readContract } from "@/lib/api/contract";
import {
  toCheckinStatsDto,
  toOverviewDto,
  toSalesDailyDto,
  toSalesDailyFromOverview,
  type OrgEventCheckinStatsDto,
  type OrgEventSalesDailyDto,
} from "@/lib/organization/event-overview-map";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";
import { MOCK_OVERVIEW_COOKIE, mockGetOrgEventOverview } from "@/mocks/org-event-overview.mock";
import type { OrgEventOverviewDto } from "@/types/org-event-overview";
import {
  catalogEventApiSchema,
  catalogTicketTypeApiSchema,
  checkinStatsApiSchema,
  overviewReportApiSchema,
  salesDailyApiSchema,
} from "@/types/org-reports-api";

export type { OrgEventCheckinStatsDto, OrgEventSalesDailyDto };

function eventPath(eventId: string): string {
  return `${API_PATHS.orgEvents}/${encodeURIComponent(eventId)}`;
}

export async function fetchOrgEventOverview(eventId: string, signal?: AbortSignal): Promise<OrgEventOverviewDto> {
  if (isMockApiDomain("org-reports")) {
    const response = await withMockLatency(() => mockGetOrgEventOverview(eventId), signal, readMockCookie(MOCK_OVERVIEW_COOKIE) === "loading" ? 8_000 : 300);
    return response.data;
  }
  const path = eventPath(eventId);
  const [event, ticketTypes, report] = await Promise.all([
    apiRequest<unknown>(path, { signal }),
    apiRequest<unknown>(`${path}/ticket-types`, { signal }),
    apiRequest<unknown>(`${path}/overview`, { signal }),
  ]);
  return toOverviewDto(
    eventId,
    readContract(catalogEventApiSchema, event.data, "event"),
    readContract(catalogTicketTypeApiSchema.array(), ticketTypes.data, "ticket-types"),
    readContract(overviewReportApiSchema, report.data, "overview"),
  );
}

export async function fetchOrgEventSalesDaily(
  eventId: string,
  from: string,
  to: string,
  ticketClassId?: string,
  signal?: AbortSignal,
): Promise<OrgEventSalesDailyDto> {
  if (isMockApiDomain("org-reports")) {
    const overview = await fetchOrgEventOverview(eventId, signal);
    return toSalesDailyFromOverview(overview, from, to, ticketClassId);
  }
  const params = new URLSearchParams({ from, to });
  if (ticketClassId) params.set("ticketClassId", ticketClassId);
  const response = await apiRequest<unknown>(`${eventPath(eventId)}/sales-daily?${params.toString()}`, { signal });
  return toSalesDailyDto(readContract(salesDailyApiSchema, response.data, "sales-daily"));
}

export async function fetchOrgEventCheckinStats(
  eventId: string,
  signal?: AbortSignal,
): Promise<OrgEventCheckinStatsDto> {
  if (isMockApiDomain("org-reports")) {
    const overview = await fetchOrgEventOverview(eventId, signal);
    const checkedIn = overview.sessions.reduce((sum, session) => sum + session.checked_in_tickets, 0);
    const total = overview.sessions.reduce((sum, session) => sum + session.total_tickets, 0);
    return {
      event_id: eventId,
      total_tickets: total,
      checked_in_tickets: checkedIn,
      checkin_rate_percent: total > 0 ? (checkedIn * 100) / total : 0,
      sessions: overview.sessions,
    };
  }
  const response = await apiRequest<unknown>(`${eventPath(eventId)}/checkin-stats`, { signal });
  return toCheckinStatsDto(
    readContract(checkinStatsApiSchema, response.data, "checkin-stats"),
    new Date().toISOString(),
  );
}
