import { localized } from "@/lib/i18n/localized-text";
import type { AppLocale } from "@/i18n/routing";
import type { OrgEventOverviewDto, OverviewDay, OverviewTicketRow } from "@/types/org-event-overview";

/** Aggregates inventory for one session or the whole event without changing lifetime sales. */
export function overviewTicketRows(report: OrgEventOverviewDto, sessionId: string, locale: AppLocale): OverviewTicketRow[] {
  return [...report.ticket_classes].sort((a, b) => b.price - a.price).map((ticket) => {
    const rows = report.inventory.filter((row) => row.ticket_class_id === ticket.id && (sessionId === "all" || row.session_id === sessionId));
    return {
      id: ticket.id,
      name: localized(ticket.name, locale),
      price: ticket.price,
      total: rows.reduce((sum, row) => sum + row.total_quantity, 0),
      sold: rows.reduce((sum, row) => sum + row.tickets_sold, 0),
      gross: rows.reduce((sum, row) => sum + row.gross_amount, 0),
      refunded: rows.reduce((sum, row) => sum + row.tickets_refunded, 0)
    };
  });
}

/** Fills missing calendar days with zero; four ink tones include the grouped tail when necessary. */
export function overviewChart(report: OrgEventOverviewDto, locale: AppLocale, otherLabel: string) {
  const tickets = [...report.ticket_classes].sort((a, b) => b.price - a.price);
  const groups = tickets.length > 4
    ? [...tickets.slice(0, 3).map((ticket) => ({
      label: localized(ticket.name, locale),
      ids: [ticket.id]
    })), {
      label: otherLabel,
      ids: tickets.slice(3).map((ticket) => ticket.id)
    }]
    : tickets.map((ticket) => ({
      label: localized(ticket.name, locale),
      ids: [ticket.id]
    }));
  const days: OverviewDay[] = [];
  const end = Date.parse(`${report.sales_through}T00:00:00Z`);
  for (let date = Date.parse(`${report.sales_from}T00:00:00Z`); date <= end; date += 86_400_000) {
    const key = new Date(date).toISOString().slice(0, 10);
    const values = groups.map((group) => report.daily_sales.filter((row) => row.sales_date === key && group.ids.includes(row.ticket_class_id)).reduce((sum, row) => ({
      sold: sum.sold + row.tickets_sold,
      gross: sum.gross + row.gross_amount
    }), {
      sold: 0,
      gross: 0
    }));
    days.push({
      date: key,
      values,
      sold: values.reduce((sum, row) => sum + row.sold, 0),
      gross: values.reduce((sum, row) => sum + row.gross, 0)
    });
  }
  return {
    groups,
    days
  };
}

/** Progress ratios remain finite for empty inventory. */
export function overviewRatio(value: number, total: number): number {
  return total > 0 ? Math.min(1, Math.max(0, value / total)) : 0;
}
