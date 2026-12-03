import { API_PATHS } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import { readContract } from "@/lib/api/contract";
import {
  toCheckinStatsDto,
  toOverviewDto,
  toSalesDailyDto,
  type OrgEventCheckinStatsDto,
  type OrgEventSalesDailyDto,
} from "@/lib/organization/event-overview-map";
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
  const params = new URLSearchParams({ from, to });
  if (ticketClassId) params.set("ticketClassId", ticketClassId);
  const response = await apiRequest<unknown>(`${eventPath(eventId)}/sales-daily?${params.toString()}`, { signal });
  return toSalesDailyDto(readContract(salesDailyApiSchema, response.data, "sales-daily"));
}

export async function fetchOrgEventCheckinStats(
  eventId: string,
  signal?: AbortSignal,
): Promise<OrgEventCheckinStatsDto> {
  const response = await apiRequest<unknown>(`${eventPath(eventId)}/checkin-stats`, { signal });
  return toCheckinStatsDto(
    readContract(checkinStatsApiSchema, response.data, "checkin-stats"),
    new Date().toISOString(),
  );
}
