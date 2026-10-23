"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import type { OrgBroadcastDto, BroadcastStatus } from "@/types/org-broadcast";
import type { OrgEvent } from "@/types/organization";
import { DataTable, type DataTableColumn } from "../ui/data-table";
import { StatusTag } from "../ui/status-tag";
import type { StatusTone } from "@/lib/organization/status-tone";
import { TablePagination } from "../ui/table-pagination";
import { ORG_BELOW_EVENT_TABS_TOP_CLASS } from "../org-layout";
import { useBroadcastCopy } from "./broadcast-copy";

const tones: Record<BroadcastStatus, StatusTone> = { DRAFT: "neutral", SCHEDULED: "waiting", PROCESSING: "waiting", COMPLETED: "positive", CANCELLED: "negative", FAILED: "negative" };

/** Ledger history becomes labeled stacked rows on phones; counts remain literal provider results. */
export function BroadcastHistory({ event, campaigns, onCancel }: { event: OrgEvent; campaigns: OrgBroadcastDto[]; onCancel: (campaign: OrgBroadcastDto) => void }) {
  const t = useBroadcastCopy();
  const f = useOrgFormatters();
  const [page, setPage] = useState(1);
  const safePage = Math.min(page, Math.max(1, Math.ceil(campaigns.length / 50)));
  const status = (row: OrgBroadcastDto) => <StatusTag tone={tones[row.status]}>{t.states[row.status]}</StatusTag>;
  const cancelAction = (row: OrgBroadcastDto) => row.status === "SCHEDULED" && row.scheduled_at && Date.parse(row.scheduled_at) > Date.now() ? <Button variant="tertiary" size="compact" className="text-danger" onClick={() => onCancel(row)} aria-label={`${t.cancel}: ${row.title}`}>{t.cancel}</Button> : null;
  const scope = (row: OrgBroadcastDto) => row.session_id ? f.formatTableDateTime(event.sessions.find((session) => session.id === row.session_id)?.startsAt ?? row.created_at) : t.all;
  const columns: DataTableColumn<OrgBroadcastDto>[] = [
    { id: "title", header: t.subject, cell: (row) => <span className="line-clamp-2 break-words" title={row.title} tabIndex={0}>{row.title}</span> },
    { id: "scope", header: t.scope, cell: scope },
    { id: "channel", header: t.channel, cell: (row) => row.channel === "EMAIL" ? "Email" : "SMS" },
    { id: "time", header: t.time, cell: (row) => <span className="flex flex-col gap-xs"><span>{row.scheduled_at ? t.scheduled : t.now}</span><time dateTime={row.scheduled_at ?? row.started_at ?? row.created_at}>{f.formatTableDateTime(row.scheduled_at ?? row.started_at ?? row.created_at)}</time></span> },
    { id: "results", header: t.results, align: "end", cell: (row) => `${f.formatCount(row.sent_count)} / ${f.formatCount(row.failed_count)} / ${f.formatCount(row.recipient_count)}` },
    { id: "status", header: t.status, cell: status },
    { id: "actions", header: t.actions, cell: cancelAction },
  ];
  return <DataTable caption={t.history} columns={columns} rows={campaigns.slice((safePage - 1) * 50, safePage * 50)} getRowKey={(row) => row.id} stickyTopClassName={ORG_BELOW_EVENT_TABS_TOP_CLASS} phoneLayout={{ type: "stack", fieldLayout: "rows", title: (row) => <span className="break-words">{row.title}</span>, status: (row) => <div className="flex shrink-0 flex-col items-end gap-xs">{status(row)}{cancelAction(row)}</div>, figureColumnIds: ["scope", "channel", "time", "results"] }} footer={<TablePagination page={safePage} total={campaigns.length} itemLabel={t.announcements} onPageChange={setPage} />} />;
}
