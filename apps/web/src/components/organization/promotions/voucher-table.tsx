"use client";
import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { orgEventPath } from "@/config/org-routes";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { useTableSort } from "@/hooks/use-table-sort";
import { voucherStatus } from "@/lib/organization/promotions";
import { toggleOrgVoucher } from "@/services/org-promotions-service";
import type { OrgPromotionsDto, OrgVoucherDto, PromotionStatus } from "@/types/org-promotions";
import type { OrgEvent } from "@/types/organization";
import type { StatusTone } from "@/lib/organization/status-tone";
import { DataTable, type DataTableColumn } from "../ui/data-table";
import { StatusTag } from "../ui/status-tag";
import { SalesMeter } from "../event-overview/sales-meter";
import { ORG_BELOW_EVENT_TABS_TOP_CLASS } from "../org-layout";
import { usePromotionsCopy } from "./promotions-copy";
import { ORG_TABLE_PAGE_SIZE, TablePagination } from "../ui/table-pagination";

const TONES: Record<PromotionStatus, StatusTone> = { DRAFT: "neutral", ACTIVE: "positive", PAUSED: "attention", EXHAUSTED: "neutral", EXPIRED: "neutral" };

/** Discount code ledger becomes stacked object rows on phones. */
export function VoucherTable({ data, event, readOnly }: { data: OrgPromotionsDto; event: OrgEvent; readOnly: boolean }) {
  const t = usePromotionsCopy(); const locale = useLocale() === "en" ? "en" : "vi";
  const f = useOrgFormatters(); const client = useQueryClient(); const apiMessage = useApiErrorMessage();
  const [now, setNow] = useState(() => Date.now());
  const [page, setPage] = useState(1);
  const { sortedRows, sort, toggleSort } = useTableSort(data.vouchers, { code: (a, b) => a.code.localeCompare(b.code), usage: (a, b) => a.used_count - b.used_count }, { columnId: "code", direction: "ascending" });
  const currentPage = Math.min(page, Math.max(1, Math.ceil(sortedRows.length / ORG_TABLE_PAGE_SIZE)));
  const rows = sortedRows.slice((currentPage - 1) * ORG_TABLE_PAGE_SIZE, currentPage * ORG_TABLE_PAGE_SIZE);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(timer); }, []);
  const mutation = useMutation({ mutationFn: ({ id, activate }: { id: string; activate: boolean }) => toggleOrgVoucher(event.id, id, activate), onSuccess: async () => { await client.invalidateQueries({ queryKey: ["org", "promotions", event.id] }); } });
  const status = (row: OrgVoucherDto) => voucherStatus(row, event.state, now);
  const badge = (row: OrgVoucherDto) => <StatusTag tone={TONES[status(row)]}>{t.states[status(row)]}</StatusTag>;
  const edit = (row: OrgVoucherDto) => <Link className="inline-flex min-h-tap-min items-center text-label-md underline underline-offset-4" href={`${orgEventPath(event.id, "promotions")}/${encodeURIComponent(row.id)}/edit`}>{t.edit}</Link>;
  const columns: DataTableColumn<OrgVoucherDto>[] = [
    { id: "code", header: t.code, isSortable: true, cell: (row) => <code className="inline-block max-w-full break-all rounded-sm bg-neutral p-sm font-code-md text-code-md">{row.code}</code> },
    { id: "discount", header: t.discount, cell: (row) => <div className="flex flex-col gap-xs tabular-nums"><span>{row.discount_type === "PERCENTAGE" ? f.formatRate((row.discount_value ?? 0) / 100) : f.formatMoney(row.discount_value ?? 0)}</span>{row.discount_type === "PERCENTAGE" && <span className="text-body-sm text-ink-subtle">{t.cap} {f.formatMoney(row.max_discount_amount ?? 0)}</span>}</div> },
    { id: "scope", header: t.scope, cell: (row) => <span className="break-words">{row.scope === "EVENT" ? t.all : data.ticket_classes.filter((item) => row.ticket_class_ids.includes(item.id)).map((item) => item.name[locale]).join(", ")}</span> },
    { id: "usage", header: t.usage, isSortable: true, align: "end", cell: (row) => <div className="flex min-w-0 flex-col gap-sm"><span>{f.formatCount(row.used_count)} / {f.formatCount(row.max_usage ?? 0)}</span><SalesMeter value={row.used_count} total={row.max_usage ?? 0} label={`${row.code}: ${t.usage}`} /></div> },
    { id: "validity", header: t.validity, cell: (row) => <span className="flex flex-col gap-xs text-body-sm">{row.valid_from && <span>{f.formatTableDateTime(row.valid_from)}</span>}{row.valid_until && <span>{t.toWord} {f.formatTableDateTime(row.valid_until)}</span>}</span> },
    { id: "status", header: t.status, cell: badge },
    { id: "actions", header: t.actions, cell: (row) => <div className="flex flex-wrap items-center gap-md">{!readOnly && edit(row)}{!readOnly && ["ACTIVE", "PAUSED"].includes(status(row)) && <Button variant="tertiary" size="compact" disabled={mutation.isPending || event.state === "SALE_PAUSED"} aria-describedby={event.state === "SALE_PAUSED" ? "promotions-paused" : undefined} onClick={() => mutation.mutate({ id: row.id, activate: status(row) !== "ACTIVE" })} aria-label={`${status(row) === "ACTIVE" ? t.pause : t.activate} ${row.code}`}>{mutation.isPending && mutation.variables?.id === row.id ? t.busy : status(row) === "ACTIVE" ? t.pause : t.activate}</Button>}</div> },
  ];
  return <div>{mutation.isError && <p role="alert" className="bg-danger-surface p-lg text-body-sm text-danger">{apiMessage(mutation.error) ?? t.saveError}</p>}<DataTable caption={t.codes} columns={columns} rows={rows} getRowKey={(row) => row.id} sort={sort} onSortChange={(columnId) => { toggleSort(columnId); setPage(1); }} stickyTopClassName={ORG_BELOW_EVENT_TABS_TOP_CLASS} phoneLayout={{ type: "stack", fieldLayout: "rows", title: (row) => columns[0].cell(row), status: badge, figureColumnIds: ["discount", "scope", "usage", "validity", "actions"] }} footer={<TablePagination page={currentPage} total={data.vouchers.length} itemLabel={t.codes.toLocaleLowerCase()} onPageChange={setPage} isDisabled={mutation.isPending} />} /></div>;
}
