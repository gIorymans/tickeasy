"use client";

import { useState } from "react";
import { ButtonLink } from "@/components/ui/button-link";
import { ORG_ROUTES, orgSettlementPath } from "@/config/org-routes";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { useOrgSettlements } from "@/hooks/use-org-settlements";
import { useTableSort } from "@/hooks/use-table-sort";
import { Link } from "@/i18n/navigation";
import { debtAmounts, SETTLEMENT_STATUS } from "@/lib/organization/settlements";
import type { OrgSettlementDto } from "@/types/org-settlements";
import { ORG_BELOW_HEADER_TOP_CLASS } from "../org-layout";
import { DataTable, type DataTableColumn } from "../ui/data-table";
import { EmptyState } from "../ui/empty-state";
import { StatusTag } from "../ui/status-tag";
import { ORG_TABLE_PAGE_SIZE, TablePagination } from "../ui/table-pagination";
import { SettlementsError, SettlementsLoading } from "./settlements-state";

const COMPARATORS = {
  end: (a: OrgSettlementDto, b: OrgSettlementDto) => (a.last_session_ends_at ?? "").localeCompare(b.last_session_ends_at ?? ""),
  gross: (a: OrgSettlementDto, b: OrgSettlementDto) => a.gross_amount - b.gross_amount,
  net: (a: OrgSettlementDto, b: OrgSettlementDto) => a.org_net_amount - b.org_net_amount,
};

export function SettlementsScreen() {
  const query = useOrgSettlements();
  const f = useOrgFormatters();
  const [page, setPage] = useState(1);
  const { sortedRows, sort, toggleSort } = useTableSort(query.data ?? [], COMPARATORS, { columnId: "end", direction: "descending" });
  const status = (row: OrgSettlementDto) => <StatusTag tone={SETTLEMENT_STATUS[row.status].tone}>{SETTLEMENT_STATUS[row.status].label}</StatusTag>;
  const name = (row: OrgSettlementDto) => <Link href={orgSettlementPath(row.id)} title={row.event_name} className="inline-flex min-h-tap-min items-center text-label-md underline underline-offset-4"><span className="line-clamp-2">{row.event_name}</span></Link>;
  const columns: DataTableColumn<OrgSettlementDto>[] = [
    { id: "event", header: "Sự kiện", cell: name },
    { id: "end", header: "Kết thúc suất cuối (D)", isSortable: true, cell: (row) => row.last_session_ends_at ? <time dateTime={row.last_session_ends_at}>{f.formatTableDateTime(row.last_session_ends_at)}</time> : "Toàn bộ suất đã hủy" },
    { id: "gross", header: "Doanh thu gộp", align: "end", isSortable: true, cell: (row) => f.formatMoney(row.gross_amount) },
    { id: "net", header: "Doanh thu ròng", align: "end", isSortable: true, cell: (row) => <Link className="inline-flex min-h-tap-min items-center underline" href={orgSettlementPath(row.id)} aria-label={`Xem bản kê ${row.event_name}: ${f.formatMoney(row.org_net_amount)}`}>{f.formatMoney(row.org_net_amount)}</Link> },
    { id: "status", header: "Trạng thái", cell: status },
  ];
  const totalDebt = (query.data ?? []).reduce((sum, row) => sum + debtAmounts(row.debt).remaining, 0);
  const currentPage = Math.min(page, Math.max(1, Math.ceil(sortedRows.length / ORG_TABLE_PAGE_SIZE)));

  return <section className="flex min-w-0 flex-col gap-2xl">
    <header><h1 className="text-headline-lg">Quyết toán</h1><p className="mt-sm text-body-sm text-ink-muted">Các kỳ quyết toán theo sự kiện · Giờ Việt Nam, GMT+7</p></header>
    {query.isPending ? <SettlementsLoading /> : query.isError ? <SettlementsError error={query.error} retry={() => void query.refetch()} /> : sortedRows.length === 0 ?
      <EmptyState message="Chưa có kỳ quyết toán nào. Quyết toán được lập khi sự kiện đủ điều kiện."
        action={<ButtonLink href={ORG_ROUTES.events} variant="secondary" size="compact">Xem sự kiện</ButtonLink>} /> : <>
        <DataTable caption="Danh sách kỳ quyết toán" columns={columns}
          rows={sortedRows.slice((currentPage - 1) * ORG_TABLE_PAGE_SIZE, currentPage * ORG_TABLE_PAGE_SIZE)} getRowKey={(row) => row.id}
          sort={sort} onSortChange={(id) => { toggleSort(id); setPage(1); }} stickyTopClassName={ORG_BELOW_HEADER_TOP_CLASS}
          phoneLayout={{ type: "stack", fieldLayout: "rows", title: name, status, figureColumnIds: ["end", "gross", "net"] }}
          footer={<TablePagination page={currentPage} total={sortedRows.length} itemLabel="kỳ quyết toán" onPageChange={setPage} />} />
        {totalDebt > 0 && <section aria-labelledby="outstanding-debt" className="flex flex-col gap-md border-t-2 border-border-strong bg-surface p-lg">
          <div className="flex flex-wrap items-center justify-between gap-md"><h2 id="outstanding-debt" className="text-headline-sm">Tổng công nợ chưa trả</h2><span className="text-price-lg tabular-nums">{f.formatMoney(totalDebt)}</span></div>
          <p className="text-body-sm text-ink-muted">Công nợ được theo dõi riêng, không tự động cấn trừ vào kỳ quyết toán của sự kiện khác.</p>
          <ul className="flex flex-col gap-sm">{sortedRows.filter((row) => debtAmounts(row.debt).remaining > 0).map((row) => <li key={row.id}><Link href={`${orgSettlementPath(row.id)}#cong-no`} className="inline-flex min-h-tap-min items-center gap-sm text-body-sm underline">{row.event_name} · {f.formatMoney(debtAmounts(row.debt).remaining)}</Link></li>)}</ul>
        </section>}
      </>}
  </section>;
}
