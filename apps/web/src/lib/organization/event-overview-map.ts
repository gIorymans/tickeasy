import type { LocalizedTextDto } from "@/types/catalog";
import type { OrgEventOverviewDto } from "@/types/org-event-overview";
import type { OrgSessionStatus } from "@/types/organization";
import type {
  CatalogEventApi,
  CatalogTicketTypeApi,
  CheckinStatsApi,
  OverviewReportApi,
  SalesDailyApi,
  SessionCheckinItemApi,
  TicketClassBreakdownApi,
} from "@/types/org-reports-api";

export interface OrgEventSalesDailyDto {
  from: string;
  to: string;
  currency: "VND";
  total_tickets_sold: number;
  total_tickets_refunded: number;
  total_gross_amount: number;
  total_refunded_amount: number;
  total_net_amount: number;
  items: {
    ticket_class_id: string;
    ticket_class_name: string | null;
    sales_date: string;
    tickets_sold: number;
    tickets_refunded: number;
    gross_amount: number;
    refunded_amount: number;
    net_amount: number;
  }[];
}

export interface OrgEventCheckinStatsDto {
  event_id: string;
  total_tickets: number;
  checked_in_tickets: number;
  checkin_rate_percent: number;
  sessions: OrgEventOverviewDto["sessions"];
}

export function toSessionStatus(status: string | null): OrgSessionStatus {
  return status === "CANCELLED" || status === "COMPLETED" ? status : "SCHEDULED";
}

export function toSessions(
  sessions: SessionCheckinItemApi[],
  fallbackUpdatedAt: string,
): OrgEventOverviewDto["sessions"] {
  return sessions.flatMap((row) => {
    if (!row.startsAt) return [];
    const startsAt = row.startsAt;
    return [
      {
        id: row.sessionId,
        starts_at: startsAt,
        status: toSessionStatus(row.status),
        checkin_opens_at: row.checkinOpensAt ?? startsAt,
        checkin_closes_at: row.checkinClosesAt ?? row.endsAt ?? startsAt,
        total_tickets: row.totalTickets,
        checked_in_tickets: row.checkedInTickets,
        updated_at: row.updatedAt ?? fallbackUpdatedAt,
      },
    ];
  });
}

export function earliestSaleStart(ticketTypes: CatalogTicketTypeApi[]): string | null {
  let earliest: string | null = null;
  for (const ticketType of ticketTypes) {
    if (!ticketType.saleStartAt) continue;
    if (earliest === null || ticketType.saleStartAt < earliest) earliest = ticketType.saleStartAt;
  }
  return earliest;
}

export function allocate(total: number, weights: readonly number[]): number[] {
  if (weights.length === 0) return [];
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  if (weightSum <= 0) return weights.map((_, index) => (index === 0 ? total : 0));
  const exact = weights.map((weight) => (total * weight) / weightSum);
  const values = exact.map((value) => Math.floor(value));
  let remainder = total - values.reduce((sum, value) => sum + value, 0);
  const byFraction = exact
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((left, right) => right.fraction - left.fraction);
  for (const entry of byFraction) {
    if (remainder <= 0) break;
    values[entry.index] = (values[entry.index] ?? 0) + 1;
    remainder -= 1;
  }
  return values;
}

export function buildInventory(
  sessions: { id: string; total_tickets: number }[],
  classes: TicketClassBreakdownApi[],
  totalsByClass: Map<string, number>,
): OrgEventOverviewDto["inventory"] {
  if (sessions.length === 0) {
    return classes.map((row) => ({
      session_id: "",
      ticket_class_id: row.ticketClassId,
      total_quantity: totalsByClass.get(row.ticketClassId) ?? 0,
      tickets_sold: row.ticketsSold,
      gross_amount: row.grossAmount,
      tickets_refunded: row.ticketsRefunded,
    }));
  }
  const weights = sessions.map((session) => Math.max(0, session.total_tickets));
  return classes.flatMap((row) => {
    const sold = allocate(row.ticketsSold, weights);
    const gross = allocate(row.grossAmount, weights);
    const refunded = allocate(row.ticketsRefunded, weights);
    return sessions.map((session, index) => ({
      session_id: session.id,
      ticket_class_id: row.ticketClassId,
      total_quantity: totalsByClass.get(row.ticketClassId) ?? 0,
      tickets_sold: sold[index] ?? 0,
      gross_amount: gross[index] ?? 0,
      tickets_refunded: refunded[index] ?? 0,
    }));
  });
}

export function toOverviewDto(
  eventId: string,
  event: CatalogEventApi,
  ticketTypes: CatalogTicketTypeApi[],
  report: OverviewReportApi,
): OrgEventOverviewDto {
  const catalogIds = new Set(ticketTypes.map((ticketType) => ticketType.id));
  const ticketClasses = [
    ...ticketTypes.map((ticketType) => ({
      id: ticketType.id,
      name: ticketType.name as LocalizedTextDto,
      price: ticketType.price ?? 0,
    })),
    ...report.ticketClasses
      .filter((row) => !catalogIds.has(row.ticketClassId))
      .map((row) => ({
        id: row.ticketClassId,
        name: { vi: row.ticketClassName ?? "", en: row.ticketClassName ?? "" },
        price: 0,
      })),
  ];
  const sessions = toSessions(report.sessions, report.updatedAt);
  const totalsByClass = new Map(ticketTypes.map((ticketType) => [ticketType.id, ticketType.totalQuantity ?? 0]));
  return {
    event_id: eventId,
    sales_open_at: event.saleStartAt ?? earliestSaleStart(ticketTypes),
    sales_from: report.salesFrom,
    sales_through: report.salesThrough,
    updated_at: report.updatedAt,
    server_time: report.serverTime,
    currency: "VND",
    ticket_classes: ticketClasses,
    inventory: buildInventory(
      sessions.map((session) => ({ id: session.id, total_tickets: session.total_tickets })),
      report.ticketClasses,
      totalsByClass,
    ),
    daily_sales: report.dailySales.map((row) => ({
      ticket_class_id: row.ticketClassId,
      sales_date: row.salesDate,
      tickets_sold: row.ticketsSold,
      gross_amount: row.grossAmount,
    })),
    sessions,
  };
}

export function toSalesDailyDto(api: SalesDailyApi): OrgEventSalesDailyDto {
  return {
    from: api.from,
    to: api.to,
    currency: "VND",
    total_tickets_sold: api.totalTicketsSold,
    total_tickets_refunded: api.totalTicketsRefunded,
    total_gross_amount: api.totalGrossAmount,
    total_refunded_amount: api.totalRefundedAmount,
    total_net_amount: api.totalNetAmount,
    items: api.items.map((item) => ({
      ticket_class_id: item.ticketClassId,
      ticket_class_name: item.ticketClassName,
      sales_date: item.salesDate,
      tickets_sold: item.ticketsSold,
      tickets_refunded: item.ticketsRefunded,
      gross_amount: item.grossAmount,
      refunded_amount: item.refundedAmount,
      net_amount: item.netAmount,
    })),
  };
}

export function toCheckinStatsDto(
  api: CheckinStatsApi,
  fallbackUpdatedAt: string,
): OrgEventCheckinStatsDto {
  return {
    event_id: api.eventId,
    total_tickets: api.totalTickets,
    checked_in_tickets: api.checkedInTickets,
    checkin_rate_percent: api.checkinRatePercent,
    sessions: toSessions(api.sessions, fallbackUpdatedAt),
  };
}

export function toSalesDailyFromOverview(
  overview: OrgEventOverviewDto,
  from: string,
  to: string,
  ticketClassId?: string,
): OrgEventSalesDailyDto {
  const items = overview.daily_sales
    .filter((row) => row.sales_date >= from && row.sales_date <= to)
    .filter((row) => !ticketClassId || row.ticket_class_id === ticketClassId)
    .map((row) => ({
      ticket_class_id: row.ticket_class_id,
      ticket_class_name: overview.ticket_classes.find((ticketClass) => ticketClass.id === row.ticket_class_id)?.name.vi ?? null,
      sales_date: row.sales_date,
      tickets_sold: row.tickets_sold,
      tickets_refunded: 0,
      gross_amount: row.gross_amount,
      refunded_amount: 0,
      net_amount: row.gross_amount,
    }));
  return {
    from,
    to,
    currency: "VND",
    total_tickets_sold: items.reduce((sum, item) => sum + item.tickets_sold, 0),
    total_tickets_refunded: 0,
    total_gross_amount: items.reduce((sum, item) => sum + item.gross_amount, 0),
    total_refunded_amount: 0,
    total_net_amount: items.reduce((sum, item) => sum + item.net_amount, 0),
    items,
  };
}
