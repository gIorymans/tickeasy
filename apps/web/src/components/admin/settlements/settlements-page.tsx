"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { AlertCircle, Eye } from "lucide-react";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import {
  AdminCode,
  AdminDateTime,
  AdminMoney,
  AdminSlaDue,
} from "@/components/admin/ui/admin-cells";
import {
  adminButtonVariants,
  ADMIN_CONTROL_HEIGHT_CLASS,
} from "@/components/admin/ui/admin-button-variants";
import {
  AdminDataTable,
  type AdminColumn,
  type AdminTableState,
} from "@/components/admin/ui/admin-data-table";
import { AdminDrawer } from "@/components/admin/ui/admin-drawer";
import { AdminFilterTabs } from "@/components/admin/ui/admin-filter-tabs";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { AdminPagination } from "@/components/admin/ui/admin-pagination";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { ADMIN_ROUTES, adminSettlementPath } from "@/config/admin-routes";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { useAdminListParams } from "@/hooks/use-admin-list-params";
import {
  useSettlementEventOptions,
  useSettlementExport,
  useSettlementOrganizerOptions,
  useSettlements,
} from "@/hooks/use-admin-settlements";
import { useFocusShortcut } from "@/hooks/use-focus-shortcut";
import { downloadCsv } from "@/lib/admin/csv";
import { SETTLEMENT_TONE } from "@/lib/admin/status";
import { cn } from "@/lib/cn";
import type {
  SettlementRowDto,
  SettlementSortKey,
  SettlementStatus,
} from "@/types/admin";

const TABS: readonly SettlementStatus[] = [
  "CALCULATED",
  "ON_HOLD",
  "APPROVED",
  "PARTIALLY_PAID",
  "PAID",
  "CANCELLED",
];

const SORTS: readonly SettlementSortKey[] = [
  "payoutDueAt",
  "dMilestone",
  "netRevenue",
  "debtAmount",
  "eventName",
  "organizerName",
];

const FILTER_KEYS = ["q", "organizer", "event", "dMilestone", "nearPayoutDue"] as const;

/**
 * Screen Danh sách quyết toán (TASK 10).
 * Features:
 * - 6 business status tabs with count badges.
 * - Filters: Keyword search with `/` shortcut, Organizer, Event, D-milestone range, Near payout due (<= 3 days).
 * - Full 2-way query string synchronization via `useAdminListParams`.
 * - Table columns: Event & STL code, Organizer, D-milestone, Payout deadline SLA, Net revenue, Liabilities, Status.
 * - Keyboard navigation (`j`/`k`/`Enter`), multi-row CSV export, and quick-look 480px drawer.
 * - Responsive stacked cards below 768px, pagination (25/50/100).
 */
export function SettlementsPage() {
  const tPages = useTranslations("AdminPages");
  const t = useTranslations("AdminSettlements");
  const tStatus = useTranslations("AdminStatus.settlement");
  const tTable = useTranslations("AdminUi.table");
  const { formatMoney, formatDateTime } = useAdminFormatters();

  const list = useAdminListParams({
    tabs: TABS,
    defaultTab: "CALCULATED",
    sorts: SORTS,
    defaultSort: "payoutDueAt",
    defaultDirection: "asc",
    filterKeys: FILTER_KEYS,
  });

  const query = useSettlements({
    status: list.tab,
    keyword: list.filters.q ?? "",
    organizer: list.filters.organizer || null,
    event: list.filters.event || null,
    dMilestone: list.filters.dMilestone || null,
    nearPayoutDue: list.filters.nearPayoutDue === "true",
    sort: list.sort,
    direction: list.direction,
    page: list.page,
    pageSize: list.pageSize,
  });

  const [nowMs] = useState(() => Date.now());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [preview, setPreview] = useState<SettlementRowDto | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [toast, setToast] = useState<{ tone: "success" | "danger"; message: string } | null>(null);
  const exportAll = useSettlementExport();
  const organizerOptionsQuery = useSettlementOrganizerOptions();
  const eventOptionsQuery = useSettlementEventOptions();
  const organizerOptions = organizerOptionsQuery.data ?? [];
  const eventOptions = eventOptionsQuery.data ?? [];

  // Debounced search input state
  const filterQ = list.filters.q ?? "";
  const [prevFilterQ, setPrevFilterQ] = useState(filterQ);
  const [keywordInput, setKeywordInput] = useState(filterQ);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Keyboard shortcut '/' focuses the search input
  useFocusShortcut(searchInputRef, "/");

  if (filterQ !== prevFilterQ) {
    setPrevFilterQ(filterQ);
    setKeywordInput(filterQ);
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      if (keywordInput !== (list.filters.q ?? "")) {
        list.setFilter("q", keywordInput);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [keywordInput, list]);

  const keywordId = useId();
  const organizerId = useId();
  const eventId = useId();
  const dMilestoneId = useId();
  const nearPayoutDueId = useId();

  const rows = query.data?.items ?? [];
  const meta = query.data?.meta;
  const selectedRows = rows.filter((row) => selected.has(row.id));

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (keywordInput !== (list.filters.q ?? "")) {
      list.setFilter("q", keywordInput);
    }
  };

  const handleExportCsv = (rowsToExport: SettlementRowDto[]) => {
    if (rowsToExport.length === 0) return;

    const headers = [
      t("csvHeaders.settlementNumber"),
      t("csvHeaders.event"),
      t("csvHeaders.organizer"),
      t("csvHeaders.dMilestone"),
      t("csvHeaders.payoutDue"),
      t("csvHeaders.grossRevenue"),
      t("csvHeaders.netRevenue"),
      t("csvHeaders.debt"),
      t("csvHeaders.status"),
      t("csvHeaders.bankName"),
      t("csvHeaders.accountNumber"),
      t("csvHeaders.accountHolder"),
      t("csvHeaders.holdReason"),
    ];

    const data = rowsToExport.map((row) => [
      row.settlement_number,
      row.event_name,
      row.organizer_name,
      row.d_milestone_label,
      formatDateTime(row.payout_due_at),
      formatMoney(row.gross_revenue),
      formatMoney(row.net_revenue),
      formatMoney(row.debt_amount > 0 ? -row.debt_amount : 0),
      tStatus(row.status),
      row.bank_account_info?.bank_name ?? "",
      row.bank_account_info?.account_number ?? "",
      row.bank_account_info?.account_holder ?? "",
      row.hold_reason ?? "",
    ]);

    downloadCsv(t("csvFileName"), headers, data);
    setToast({ tone: "success", message: t("csvSuccess") });
    setTimeout(() => {
      setToast(null);
    }, 4500);
  };

  const handleExportAll = () => {
    exportAll.mutate(
      {
        status: list.tab,
        organizer: list.filters.organizer || null,
        event: list.filters.event || null,
        keyword: list.filters.q || null,
      },
      {
        onSuccess: () => {
          setToast({ tone: "success", message: t("csvSuccess") });
          setTimeout(() => setToast(null), 4500);
        },
        onError: (error) => {
          setToast({
            tone: "danger",
            message: error instanceof Error ? error.message : t("errorMessage"),
          });
          setTimeout(() => setToast(null), 4500);
        },
      },
    );
  };

  const tableState: AdminTableState = query.isPending
    ? { status: "loading" }
    : query.isError
      ? {
          status: "error",
          message: t("errorMessage"),
          onRetry: () => void query.refetch(),
        }
      : { status: "ready" };

  const columns: AdminColumn<SettlementRowDto>[] = [
    {
      id: "event",
      header: t("table.event"),
      sortKey: "eventName",
      cell: (row) => (
        <div className="flex flex-col gap-0.5 min-w-0 max-w-full">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="truncate font-medium text-admin-ink">{row.event_name}</span>
            {row.has_pending_bank_change && (
              <span
                className="inline-flex shrink-0 items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-admin-label-sm font-medium text-amber-900 dark:bg-amber-950/60 dark:text-amber-300"
                title={t("drawer.bankPendingWarning")}
              >
                <AlertCircle className="size-3 shrink-0" aria-hidden />
                <span>{t("drawer.bankPendingWarningShort")}</span>
              </span>
            )}
          </div>
          <span className="font-admin-mono text-admin-label-sm text-admin-ink-muted">
            {row.settlement_number}
          </span>
        </div>
      ),
    },
    {
      id: "organizer",
      header: t("table.organizer"),
      sortKey: "organizerName",
      cell: (row) => (
        <span className="truncate text-admin-body-md text-admin-ink">{row.organizer_name}</span>
      ),
    },
    {
      id: "dMilestone",
      header: t("table.dMilestone"),
      sortKey: "dMilestone",
      cell: (row) => (
        <span className="inline-flex rounded-admin-sm bg-admin-canvas px-2 py-0.5 font-admin-mono text-admin-label-sm font-medium text-admin-ink">
          {row.d_milestone_label}
        </span>
      ),
    },
    {
      id: "payoutDue",
      header: t("table.payoutDue"),
      sortKey: "payoutDueAt",
      align: "end",
      cell: (row) => (
        <AdminSlaDue
          dueAt={row.payout_due_at}
          dueSoonHours={24}
          nowMs={query.dataUpdatedAt || nowMs}
        />
      ),
    },
    {
      id: "netRevenue",
      header: t("table.netRevenue"),
      sortKey: "netRevenue",
      align: "end",
      cell: (row) => <AdminMoney amount={row.net_revenue} />,
    },
    {
      id: "debt",
      header: t("table.debt"),
      sortKey: "debtAmount",
      align: "end",
      cell: (row) => (
        <AdminMoney amount={row.debt_amount > 0 ? -row.debt_amount : 0} />
      ),
    },
    {
      id: "status",
      header: t("table.status"),
      cell: (row) => (
        <AdminStatusTag
          tone={SETTLEMENT_TONE[row.status]}
          label={tStatus(row.status)}
        />
      ),
    },
    {
      id: "actions",
      header: t("table.actions"),
      align: "end",
      cell: (row) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setPreview(row);
            setIsPreviewOpen(true);
          }}
          className={cn(
            adminButtonVariants({ variant: "ghost" }),
            "h-8 px-2 text-admin-label-sm text-admin-ink-muted hover:text-admin-ink",
          )}
          title={t("drawer.title")}
          aria-label={`${t("drawer.title")} ${row.settlement_number}`}
        >
          <Eye className="size-4" aria-hidden />
        </button>
      ),
    },
  ];

  const totalCount = meta?.total ?? 0;
  const nearCount = meta?.near_payout_due_count ?? 0;

  return (
    <AdminPage>
      <AdminPageHeader
        title={tPages("settlements")}
        description={t("summary", { total: totalCount, near: nearCount })}
      />

      {/* Toast Notification */}
      {toast && (
        <AdminNotice
          tone={toast.tone}
          message={toast.message}
          action={
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-admin-label-sm underline hover:no-underline"
            >
              {tTable("clearSelection") === "Bỏ chọn" ? "Đóng" : "Dismiss"}
            </button>
          }
        />
      )}

      {/* 6 Status Tabs */}
      <AdminFilterTabs
        label={t("statusTabsLabel")}
        activeId={list.tab}
        tabs={TABS.map((tab) => ({
          id: tab,
          label: tStatus(tab),
          count: meta?.counts_by_status[tab],
          href: list.tabHref(tab),
        }))}
      />

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-end gap-admin-md">
        {/* Debounced Search */}
        <form onSubmit={handleSearchSubmit} role="search" className="flex flex-col gap-admin-xs">
          <label htmlFor={keywordId} className="text-admin-label-md text-admin-ink-muted">
            {t("filters.keywordLabel")}
          </label>
          <div className="flex gap-admin-sm">
            <input
              ref={searchInputRef}
              id={keywordId}
              name="q"
              type="search"
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              placeholder={t("filters.keywordPlaceholder")}
              className={cn(
                "w-full min-w-0 rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info md:w-[320px] max-md:text-[16px]",
                ADMIN_CONTROL_HEIGHT_CLASS,
              )}
            />
            <button type="submit" className={adminButtonVariants({ variant: "secondary" })}>
              {t("filters.submitSearch")}
            </button>
          </div>
        </form>

        {/* Organizer Filter */}
        <div className="flex flex-col gap-admin-xs">
          <label htmlFor={organizerId} className="text-admin-label-md text-admin-ink-muted">
            {t("filters.organizerLabel")}
          </label>
          <select
            id={organizerId}
            value={list.filters.organizer ?? ""}
            onChange={(e) => list.setFilter("organizer", e.target.value)}
            className={cn(
              "rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info max-w-[220px]",
              ADMIN_CONTROL_HEIGHT_CLASS,
            )}
          >
            <option value="">{t("filters.organizerAll")}</option>
            {organizerOptions.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
        </div>

        {/* Event Filter */}
        <div className="flex flex-col gap-admin-xs">
          <label htmlFor={eventId} className="text-admin-label-md text-admin-ink-muted">
            {t("filters.eventLabel")}
          </label>
          <select
            id={eventId}
            value={list.filters.event ?? ""}
            onChange={(e) => list.setFilter("event", e.target.value)}
            className={cn(
              "rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info max-w-[220px]",
              ADMIN_CONTROL_HEIGHT_CLASS,
            )}
          >
            <option value="">{t("filters.eventAll")}</option>
            {eventOptions.map((evt) => (
              <option key={evt.id} value={evt.id}>
                {evt.name}
              </option>
            ))}
          </select>
        </div>

        {/* D-Milestone Range */}
        <div className="flex flex-col gap-admin-xs">
          <label htmlFor={dMilestoneId} className="text-admin-label-md text-admin-ink-muted">
            {t("filters.dMilestoneLabel")}
          </label>
          <select
            id={dMilestoneId}
            value={list.filters.dMilestone ?? ""}
            onChange={(e) => list.setFilter("dMilestone", e.target.value)}
            className={cn(
              "rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info",
              ADMIN_CONTROL_HEIGHT_CLASS,
            )}
          >
            <option value="">{t("filters.dMilestoneAll")}</option>
            <option value="D3">{t("filters.dMilestoneD3")}</option>
            <option value="D7">{t("filters.dMilestoneD7")}</option>
            <option value="D15">{t("filters.dMilestoneD15")}</option>
          </select>
        </div>

        {/* Near Payout Due Toggle */}
        <div className="flex items-center gap-2 pb-2">
          <input
            id={nearPayoutDueId}
            type="checkbox"
            checked={list.filters.nearPayoutDue === "true"}
            onChange={(e) => list.setFilter("nearPayoutDue", e.target.checked ? "true" : "")}
            className="size-4 rounded border-admin-border-strong text-admin-info focus:ring-admin-info cursor-pointer"
          />
          <label
            htmlFor={nearPayoutDueId}
            className="text-admin-body-md font-medium text-admin-ink cursor-pointer select-none"
          >
            {t("filters.nearPayoutDue")}
            {nearCount > 0 && (
              <span className="ml-1.5 rounded-full bg-admin-warning-surface px-1.5 py-0.5 text-admin-label-sm font-semibold text-admin-warning">
                {nearCount}
              </span>
            )}
          </label>
        </div>

        {/* Clear Filters Button */}
        {list.hasFilters && (
          <button
            type="button"
            onClick={list.clearFilters}
            className={adminButtonVariants({ variant: "ghost" })}
          >
            {t("filters.clearFilters")}
          </button>
        )}

        {/* Export All CSV Button (when no specific rows selected) */}
        {selectedRows.length === 0 && rows.length > 0 && (
          <div className="ml-auto">
            <button
              type="button"
              onClick={handleExportAll}
              disabled={exportAll.isPending}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              {t("exportCsvAll")}
            </button>
          </div>
        )}
      </div>

      {/* Multi-selection Toolbar for CSV export */}
      {selectedRows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-admin-md rounded-admin-md border border-admin-border bg-admin-surface p-admin-md">
          <p className="text-admin-body-md font-medium text-admin-ink">
            {tTable("selected", { count: selectedRows.length })}
          </p>
          <div className="flex items-center gap-admin-sm">
            <button
              type="button"
              onClick={() => handleExportCsv(selectedRows)}
              className={adminButtonVariants({ variant: "primary" })}
            >
              {t("exportCsv", { count: selectedRows.length })}
            </button>
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className={adminButtonVariants({ variant: "ghost" })}
            >
              {tTable("clearSelection")}
            </button>
          </div>
        </div>
      )}

      {/* Main Data Table */}
      <AdminDataTable
        caption={t("table.caption")}
        columns={columns}
        rows={rows}
        state={tableState}
        getRowKey={(row) => row.id}
        getRowLabel={(row) => `${row.event_name} (${row.settlement_number})`}
        getRowHref={(row) => adminSettlementPath(row.id)}
        onPreviewRow={(row) => {
          setPreview(row);
          setIsPreviewOpen(true);
        }}
        activeRowKey={isPreviewOpen ? (preview?.id ?? null) : null}
        sort={{ key: list.sort, direction: list.direction }}
        onSort={(key) => {
          const next = SORTS.find((item) => item === key);
          if (next) list.toggleSort(next);
        }}
        selection={{ selectedKeys: selected, onChange: setSelected }}
        empty={
          list.hasFilters
            ? {
                message: t("filteredEmptyMessage"),
                action: (
                  <button
                    type="button"
                    onClick={list.clearFilters}
                    className={adminButtonVariants({ variant: "secondary" })}
                  >
                    {t("filters.clearFilters")}
                  </button>
                ),
              }
            : { message: t("emptyMessage") }
        }
        phone={{
          statusColumnId: "status",
          fieldColumnIds: ["organizer", "dMilestone", "netRevenue"],
        }}
        keyboardNavigation
        footer={
          meta && meta.total > 0 ? (
            <AdminPagination
              page={list.page}
              pageSize={list.pageSize}
              total={meta.total}
              onPageChange={list.setPage}
              onPageSizeChange={list.setPageSize}
            />
          ) : null
        }
      />

      {/* Quick-look Drawer (480px) */}
      <AdminDrawer
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        title={preview?.settlement_number ?? t("drawer.title")}
        detailHref={preview ? adminSettlementPath(preview.id) : ADMIN_ROUTES.settlements}
      >
        {preview && (
          <div className="flex flex-col gap-admin-lg">
            {/* Pending Bank Change Alert */}
            {preview.has_pending_bank_change && (
              <AdminNotice
                tone="warning"
                message={t("drawer.bankPendingWarning")}
              />
            )}

            {/* Hold Reason Alert */}
            {preview.hold_reason && (
              <div className="rounded-admin-md border border-admin-warning/30 bg-admin-warning-surface p-admin-md">
                <p className="text-admin-label-md font-semibold text-admin-warning">
                  {t("drawer.holdReason")}
                </p>
                <p className="mt-1 text-admin-body-md text-admin-ink">
                  {preview.hold_reason}
                </p>
              </div>
            )}

            {/* Settlement Overview */}
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-admin-lg gap-y-admin-md text-admin-body-md">
              <dt className="text-admin-ink-muted">{t("drawer.settlementNumber")}</dt>
              <dd className="group/row">
                <AdminCode value={preview.settlement_number} />
              </dd>

              <dt className="text-admin-ink-muted">{t("drawer.event")}</dt>
              <dd className="font-medium text-admin-ink">{preview.event_name}</dd>

              <dt className="text-admin-ink-muted">{t("drawer.organizer")}</dt>
              <dd className="text-admin-ink">{preview.organizer_name}</dd>

              <dt className="text-admin-ink-muted">{t("drawer.status")}</dt>
              <dd>
                <AdminStatusTag
                  tone={SETTLEMENT_TONE[preview.status]}
                  label={tStatus(preview.status)}
                />
              </dd>

              <dt className="text-admin-ink-muted">{t("drawer.dMilestone")}</dt>
              <dd className="font-admin-mono font-medium">{preview.d_milestone_label}</dd>

              <dt className="text-admin-ink-muted">{t("drawer.payoutDue")}</dt>
              <dd className="flex flex-col gap-1">
                <AdminDateTime value={preview.payout_due_at} />
                <AdminSlaDue
                  dueAt={preview.payout_due_at}
                  dueSoonHours={24}
                  nowMs={query.dataUpdatedAt || nowMs}
                />
              </dd>

              <dt className="text-admin-ink-muted">{t("drawer.grossRevenue")}</dt>
              <dd>
                <AdminMoney amount={preview.gross_revenue} />
              </dd>

              <dt className="text-admin-ink-muted">{t("drawer.netRevenue")}</dt>
              <dd>
                <AdminMoney amount={preview.net_revenue} emphasis />
              </dd>

              <dt className="text-admin-ink-muted">{t("drawer.debtAmount")}</dt>
              <dd>
                <AdminMoney
                  amount={preview.debt_amount > 0 ? -preview.debt_amount : 0}
                />
              </dd>

              {preview.paid_amount !== undefined && preview.paid_amount > 0 && (
                <>
                  <dt className="text-admin-ink-muted">{t("drawer.paidAmount")}</dt>
                  <dd>
                    <AdminMoney amount={preview.paid_amount} />
                  </dd>
                </>
              )}
            </dl>

            {/* Payout Bank Account Details */}
            {preview.bank_account_info && (
              <div className="flex flex-col gap-admin-sm rounded-admin-md border border-admin-border bg-admin-canvas p-admin-md">
                <h3 className="text-admin-label-md font-semibold text-admin-ink">
                  {t("drawer.bankAccount")}
                </h3>
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-admin-md gap-y-admin-sm text-admin-body-sm">
                  <dt className="text-admin-ink-muted">{t("drawer.bankName")}</dt>
                  <dd className="font-medium text-admin-ink">
                    {preview.bank_account_info.bank_name}
                  </dd>

                  <dt className="text-admin-ink-muted">{t("drawer.accountNumber")}</dt>
                  <dd className="group/row">
                    <AdminCode value={preview.bank_account_info.account_number} />
                  </dd>

                  <dt className="text-admin-ink-muted">{t("drawer.accountHolder")}</dt>
                  <dd className="font-admin-mono font-medium text-admin-ink">
                    {preview.bank_account_info.account_holder}
                  </dd>
                </dl>
              </div>
            )}
          </div>
        )}
      </AdminDrawer>
    </AdminPage>
  );
}
