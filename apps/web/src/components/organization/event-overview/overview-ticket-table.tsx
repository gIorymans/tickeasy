"use client";

import { useLocale } from "next-intl";
import { useState } from "react";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { overviewTicketRows } from "@/lib/organization/event-overview";
import type { OrgEventOverviewDto, OverviewTicketRow } from "@/types/org-event-overview";
import { ORG_BELOW_EVENT_TABS_TOP_CLASS } from "../org-layout";
import { DataTable, type DataTableColumn } from "../ui/data-table";
import { StatusTag } from "../ui/status-tag";
import { useOverviewCopy } from "./overview-copy";
import { SalesMeter } from "./sales-meter";

/** Session filter only scopes the inventory table; the event KPI strip keeps its event-wide meaning. */
export function OverviewTicketTable({ report }: { report: OrgEventOverviewDto }) {
  const c = useOverviewCopy();
  const locale = useLocale();
  const f = useOrgFormatters();
  const [sessionId, setSessionId] = useState("all");
  const rows = overviewTicketRows(report, sessionId, locale);
  const total = rows.reduce((sum, row) => ({
    sold: sum.sold + row.sold,
    total: sum.total + row.total,
    gross: sum.gross + row.gross
  }), {
    sold: 0,
    total: 0,
    gross: 0
  });
  const quantity = (row: OverviewTicketRow) => <div className="ml-auto flex min-w-0 flex-col gap-sm text-right">
    <span>
      {f.formatQuantityOf(row.sold, row.total, c.tickets)}
    </span>
    <SalesMeter value={row.sold} total={row.total} label={`${c.progress}: ${row.name}`} />
  </div>;
  const title = (row: OverviewTicketRow) => <div className="flex flex-wrap items-center gap-sm">
    <span>
      {row.name}
    </span>
    {row.total > 0 && row.sold >= row.total ? <StatusTag tone="neutral">
      {c.soldOut}
    </StatusTag> : row.total > 0 && (row.total - row.sold) / row.total < .1 ? <StatusTag tone="attention">
      {c.low}
    </StatusTag> : null}
  </div>;
  const columns: DataTableColumn<OverviewTicketRow>[] = [
    {
      id: "name",
      header: c.ticketClass,
      cell: title
    },
    {
      id: "quantity",
      header: c.quantity,
      align: "end",
      cell: quantity,
      total: f.formatQuantityOf(total.sold, total.total, c.tickets)
    },
    {
      id: "gross",
      header: c.gross,
      align: "end",
      cell: (row) => f.formatMoney(row.gross),
      total: f.formatMoney(total.gross)
    },
  ];
  return <section aria-labelledby="overview-ticket-heading" className="min-w-0 bg-surface">
    <div className="flex flex-wrap items-end justify-between gap-lg p-lg md:p-xl">
      <h2 id="overview-ticket-heading" className="text-headline-sm">
        {c.ticketClasses}
      </h2>
      <div className="flex min-w-0 flex-col gap-sm">
        <label htmlFor="overview-session-filter" className="text-label-md">
          {c.session}
        </label>
        <select id="overview-session-filter" value={sessionId} onChange={(event) => setSessionId(event.target.value)} className="h-tap-min max-w-full rounded-sm border border-border-strong bg-surface px-md text-body-sm">
          <option value="all">
            {c.allSessions}
          </option>
          {report.sessions.map((session) => <option key={session.id} value={session.id}>
            {f.formatTableDateTime(session.starts_at)}
          </option>)}
        </select>
      </div>
    </div>
    {rows.length ? <DataTable caption={c.ticketClasses} columns={columns} rows={rows} getRowKey={(row) => row.id} totalLabel={c.total} phoneLayout={{
      type: "stack",
      title,
      figureColumnIds: ["quantity", "gross"]
    }} stickyTopClassName={ORG_BELOW_EVENT_TABS_TOP_CLASS} /> : <p className="p-lg text-body-sm text-ink-muted">
      {c.noClasses}
    </p>}
  </section>;
}
