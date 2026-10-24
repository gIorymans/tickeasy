"use client";

import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { overviewRatio } from "@/lib/organization/event-overview";
import type { OrgEventOverviewDto, OverviewSession } from "@/types/org-event-overview";
import { ORG_BELOW_EVENT_TABS_TOP_CLASS } from "../org-layout";
import { DataTable, type DataTableColumn } from "../ui/data-table";
import { StatusTag } from "../ui/status-tag";
import { useOverviewCopy } from "./overview-copy";

/** Catalog session state alongside sales inventory and the separate check-in read model. */
export function OverviewSessions({ report }: { report: OrgEventOverviewDto }) {
  const c = useOverviewCopy();
  const f = useOrgFormatters();
  const now = Date.parse(report.server_time);
  const status = (row: OverviewSession) => <StatusTag tone={row.status === "CANCELLED" ? "negative" : row.status === "COMPLETED" ? "neutral" : now >= Date.parse(row.checkin_opens_at) && now <= Date.parse(row.checkin_closes_at) ? "positive" : "waiting"}>
    {row.status !== "SCHEDULED" ? c[row.status] : now >= Date.parse(row.checkin_opens_at) && now <= Date.parse(row.checkin_closes_at) ? c.inProgress : now > Date.parse(row.checkin_closes_at) ? c.checkinClosed : c.SCHEDULED}
  </StatusTag>;
  const columns: DataTableColumn<OverviewSession>[] = [
    {
      id: "starts",
      header: c.start,
      cell: (row) => f.formatTableDateTime(row.starts_at)
    },
    {
      id: "status",
      header: c.status,
      cell: status
    },
    {
      id: "sold",
      header: c.quantity,
      align: "end",
      cell: (row) => { const inventory = report.inventory.filter((item) => item.session_id === row.id); return f.formatQuantityOf(inventory.reduce((sum, item) => sum + item.tickets_sold, 0), inventory.reduce((sum, item) => sum + item.total_quantity, 0), c.tickets); }
    },
    {
      id: "checkin",
      header: c.checkinRate,
      align: "end",
      cell: (row) => now >= Date.parse(row.checkin_opens_at) ? <span>
        {f.formatRate(overviewRatio(row.checked_in_tickets, row.total_tickets))}
        <span className="block text-body-sm text-ink-subtle">
          {f.formatQuantityOf(row.checked_in_tickets, row.total_tickets, c.tickets)}
        </span>
      </span> : <span className="text-ink-subtle">
        {c.awaitingCheckin}
      </span>
    },
  ];
  return <section aria-labelledby="overview-sessions-heading" className="min-w-0 bg-surface">
    <div className="p-lg md:p-xl">
      <h2 id="overview-sessions-heading" className="text-headline-sm">
        {c.sessions}
      </h2>
      <p className="mt-xs text-body-sm text-ink-subtle">
        {c.timezone}
      </p>
    </div>
    {report.sessions.length ? <DataTable caption={c.sessions} columns={columns} rows={report.sessions} getRowKey={(row) => row.id} stickyTopClassName={ORG_BELOW_EVENT_TABS_TOP_CLASS} phoneLayout={{
      type: "stack",
      title: (row) => f.formatTableDateTime(row.starts_at),
      status,
      figureColumnIds: ["sold", "checkin"]
    }} /> : <p className="p-lg text-body-sm text-ink-muted">
      {c.noSessions}
    </p>}
  </section>;
}
