import { API_PATHS, isMockApiDomain } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";
import { MOCK_OVERVIEW_COOKIE, mockGetOrgEventOverview } from "@/mocks/org-event-overview.mock";
import type { LocalizedTextDto } from "@/types/catalog";
import type { OrgEventOverviewDto } from "@/types/org-event-overview";
import type { OrgSessionStatus } from "@/types/organization";

/** Camel-case shape returned by the catalog overview endpoint. */
interface OverviewResponse {
  eventId: string;
  salesOpenAt: string | null;
  salesFrom: string;
  salesThrough: string;
  updatedAt: string;
  serverTime: string;
  currency: "VND";
  ticketClasses: { id: string; name: LocalizedTextDto; price: number }[];
  inventory: { sessionId: string; ticketClassId: string; totalQuantity: number; ticketsSold: number; grossAmount: number; ticketsRefunded: number }[];
  dailySales: { ticketClassId: string; salesDate: string; ticketsSold: number; grossAmount: number }[];
  sessions: { id: string; startsAt: string; status: OrgSessionStatus; checkinOpensAt: string; checkinClosesAt: string; totalTickets: number; checkedInTickets: number; updatedAt: string }[];
}

function toOverviewDto(report: OverviewResponse): OrgEventOverviewDto {
  return {
    event_id: report.eventId,
    sales_open_at: report.salesOpenAt,
    sales_from: report.salesFrom,
    sales_through: report.salesThrough,
    updated_at: report.updatedAt,
    server_time: report.serverTime,
    currency: report.currency,
    ticket_classes: report.ticketClasses,
    inventory: report.inventory.map((row) => ({ session_id: row.sessionId, ticket_class_id: row.ticketClassId, total_quantity: row.totalQuantity, tickets_sold: row.ticketsSold, gross_amount: row.grossAmount, tickets_refunded: row.ticketsRefunded })),
    daily_sales: report.dailySales.map((row) => ({ ticket_class_id: row.ticketClassId, sales_date: row.salesDate, tickets_sold: row.ticketsSold, gross_amount: row.grossAmount })),
    sessions: report.sessions.map((row) => ({ id: row.id, starts_at: row.startsAt, status: row.status, checkin_opens_at: row.checkinOpensAt, checkin_closes_at: row.checkinClosesAt, total_tickets: row.totalTickets, checked_in_tickets: row.checkedInTickets, updated_at: row.updatedAt })),
  };
}

/** Loads the authorized event report. Sales figures stay zero until the backend has a sales source. */
export async function fetchOrgEventOverview(eventId: string, signal?: AbortSignal): Promise<OrgEventOverviewDto> {
  if (isMockApiDomain("org-events")) {
    const response = await withMockLatency(() => mockGetOrgEventOverview(eventId), signal, readMockCookie(MOCK_OVERVIEW_COOKIE) === "loading" ? 8_000 : 300);
    return response.data;
  }
  const response = await apiRequest<OverviewResponse>(`${API_PATHS.orgEvents}/${encodeURIComponent(eventId)}/overview`, { signal });
  return toOverviewDto(response.data);
}
