"use client";

import { useTranslations } from "next-intl";
import { isMockApiDomain } from "@/config/api";
import { useId, useRef, useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Coins, Download, Eye, RotateCcw, Search, X } from "lucide-react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import {
  AdminCode,
  AdminDateTime,
  AdminMoney,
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
import { ADMIN_OVERLAY_ROOT_CLASS } from "@/components/admin/ui/admin-overlay";
import { AdminPagination } from "@/components/admin/ui/admin-pagination";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { ADMIN_ROUTES, adminDebtPath, adminSettlementPath } from "@/config/admin-routes";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { useAdminListParams } from "@/hooks/use-admin-list-params";
import { useDebts, useRecordDebtPayment } from "@/hooks/use-admin-debts";
import { useFocusShortcut } from "@/hooks/use-focus-shortcut";
import { downloadCsv } from "@/lib/admin/csv";
import { DEBT_TONE } from "@/lib/admin/status";
import { cn } from "@/lib/cn";
import type {
  DebtDetailDto,
  DebtRowDto,
  DebtSortKey,
  DebtStatus,
} from "@/types/admin";

/** Reason filter options; labels come from `reasons.<id>`. */
const DEBT_REASON_OPTIONS = [{ id: "EVENT_CANCELLATION" }, { id: "ADJUSTMENT" }, { id: "OTHER" }] as const;

const TABS: readonly DebtStatus[] = [
  "UNPAID",
  "PARTIALLY_PAID",
  "PAID",
  "CANCELLED",
];

const SORTS: readonly DebtSortKey[] = [
  "createdAt",
  "incurredAt",
  "amount",
  "paidAmount",
  "remainingAmount",
  "organizerName",
  "eventName",
];

const FILTER_KEYS = ["q", "reason", "organizer"] as const;

/**
 * Screen Danh sách công nợ (TASK 12).
 * Features:
 * - 4 business status tabs: UNPAID, PARTIALLY_PAID, PAID, CANCELLED with count badges.
 * - Summary metric banner: "Tổng công nợ chưa thu theo bộ lọc" (from query.data.meta.total_uncollected_amount).
 * - Filter bar: Keyword search with `/` shortcut, filter by reason, filter by organizer.
 * - Full 2-way query string synchronization via `useAdminListParams`.
 * - Table columns: Organizer, Event, Incurred reason, Original amount, Paid, Remaining (danger negative format), Incurred date (Asia/Ho_Chi_Minh), Status.
 * - Keyboard navigation (`j`/`k`/`Enter`), multi-row CSV export, and quick-look 480px drawer.
 * - Repayment recording modal from drawer or table.
 * - Responsive stacked cards below 768px, pagination (25/50/100).
 */
export function DebtsPage() {
  const tPages = useTranslations("AdminPages");
  const t = useTranslations("AdminDebts");
  const tStatus = useTranslations("AdminStatus.debt");
  const tTable = useTranslations("AdminUi.table");
  const { formatMoney, formatDateTime } = useAdminFormatters();

  const list = useAdminListParams({
    tabs: TABS,
    defaultTab: "UNPAID",
    sorts: SORTS,
    defaultSort: "createdAt",
    defaultDirection: "desc",
    filterKeys: FILTER_KEYS,
  });

  const query = useDebts({
    status: list.tab,
    keyword: list.filters.q ?? "",
    reason: list.filters.reason || null,
    organizer: list.filters.organizer || null,
    sort: list.sort,
    direction: list.direction,
    page: list.page,
    pageSize: list.pageSize,
  });

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [preview, setPreview] = useState<DebtRowDto | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState<DebtRowDto | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentModalMode, setPaymentModalMode] = useState<"FULL" | "PARTIAL">("PARTIAL");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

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

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    list.setFilter("q", keywordInput);
  };

  const handleClearFilters = () => {
    setKeywordInput("");
    list.clearFilters();
  };

  const showToast = (message: string) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  // Open Quick-Look Drawer
  const handlePreview = (row: DebtRowDto) => {
    setPreview(row);
    setIsPreviewOpen(true);
  };

  // Open Repayment Modal
  const handleOpenPaymentModal = (row: DebtRowDto, mode: "FULL" | "PARTIAL" = "PARTIAL") => {
    // Close the quick-look drawer first so the payment dialog is the only overlay on screen.
    setIsPreviewOpen(false);
    setPaymentTarget(row);
    setPaymentModalMode(mode);
    setIsPaymentModalOpen(true);
  };

  // Multi-row CSV Export
  const handleExportCsv = () => {
    const allRows = query.data?.items ?? [];
    const rowsToExport =
      selected.size > 0 ? allRows.filter((row) => selected.has(row.id)) : allRows;

    if (rowsToExport.length === 0) return;

    const headers = [
      t("csvHeaders.debtCode"),
      t("csvHeaders.organizer"),
      t("csvHeaders.event"),
      t("csvHeaders.settlement"),
      t("csvHeaders.reasonType"),
      t("csvHeaders.reasonDetail"),
      t("csvHeaders.amount"),
      t("csvHeaders.paidAmount"),
      t("csvHeaders.remainingAmount"),
      t("csvHeaders.incurredAt"),
      t("csvHeaders.status"),
    ];

    const dataRows = rowsToExport.map((row) => [
      row.debt_code,
      row.organizer_name,
      row.event_name,
      row.settlement_number || "-",
      row.reason_type,
      row.reason_detail || "-",
      String(row.original_amount ?? row.amount),
      String(row.paid_amount),
      String(row.remaining_amount),
      formatDateTime(row.created_at || row.incurred_at),
      tStatus(row.status),
    ]);

    downloadCsv(t("csvFileName"), headers, dataRows);
    showToast(t("csvSuccess"));
  };

  // Table columns definition
  const columns: AdminColumn<DebtRowDto>[] = [
    {
      id: "organizer",
      header: t("table.organizer"),
      align: "start",
      sortKey: "organizerName",
      cell: (row) => (
        <div className="flex flex-col gap-0.5 min-w-0 max-w-full">
          <span className="truncate font-medium text-admin-ink" title={row.organizer_name}>
            {row.organizer_name}
          </span>
          <span className="font-admin-mono text-admin-label-sm text-admin-ink-muted">
            {row.debt_code}
          </span>
        </div>
      ),
    },
    {
      id: "event",
      header: t("table.event"),
      align: "start",
      sortKey: "eventName",
      cell: (row) => (
        <div className="flex flex-col max-w-[180px]">
          <span className="font-medium text-admin-ink truncate" title={row.event_name}>
            {row.event_name}
          </span>
          {row.settlement_number && (
            <span className="text-admin-body-sm text-admin-ink-subtle truncate">
              Kỳ QT: <span className="font-admin-mono">{row.settlement_number}</span>
            </span>
          )}
        </div>
      ),
    },
    {
      id: "reason",
      header: t("table.reason"),
      align: "start",
      cell: (row) => {
        const isCancel = row.reason_type === "EVENT_CANCELLATION";
        const label = isCancel
          ? t("reasons.EVENT_CANCELLATION")
          : row.reason_type === "ADJUSTMENT"
            ? t("reasons.ADJUSTMENT")
            : t("reasons.OTHER");

        return (
          <div className="flex flex-col max-w-[170px]">
            <span
              className={cn(
                "inline-block rounded px-1.5 py-0.5 text-admin-label-sm font-medium max-w-[160px] truncate",
                isCancel
                  ? "bg-admin-danger/10 text-admin-danger"
                  : "bg-admin-warning/15 text-admin-warning"
              )}
              title={label}
            >
              {label}
            </span>
            {row.reason_detail && (
              <span
                className="text-admin-body-sm text-admin-ink-muted truncate mt-0.5"
                title={row.reason_detail}
              >
                {row.reason_detail}
              </span>
            )}
          </div>
        );
      },
    },
    {
      id: "amount",
      header: t("table.amount"),
      align: "end",
      sortKey: "amount",
      cell: (row) => (
        <span className="font-admin-sans">
          <AdminMoney amount={row.original_amount ?? row.amount} />
        </span>
      ),
    },
    {
      id: "paidAmount",
      header: t("table.paidAmount"),
      align: "end",
      sortKey: "paidAmount",
      isSecondary: true,
      cell: (row) => (
        <div className="flex flex-col items-end">
          <span className="font-admin-sans">
            <AdminMoney amount={row.paid_amount} />
          </span>
          {row.paid_amount > 0 && (
            <span className="text-[11px] text-admin-ink-subtle">
              {row.status === "PAID" ? "Đã tất toán" : "Theo đợt"}
            </span>
          )}
        </div>
      ),
    },
    {
      id: "remaining",
      header: t("table.remainingAmount"),
      align: "end",
      sortKey: "remainingAmount",
      cell: (row) => (
        <span className="font-admin-sans">
          {row.remaining_amount > 0 ? (
            <AdminMoney amount={row.remaining_amount} emphasis />
          ) : (
            <AdminMoney amount={0} />
          )}
        </span>
      ),
    },
    {
      id: "incurredAt",
      header: t("table.incurredAt"),
      align: "start",
      sortKey: "createdAt",
      isSecondary: true,
      cell: (row) => (
        <AdminDateTime value={row.created_at || row.incurred_at} />
      ),
    },
    {
      id: "status",
      header: t("table.status"),
      align: "start",
      cell: (row) => (
        <AdminStatusTag
          tone={DEBT_TONE[row.status]}
          label={tStatus(row.status)}
        />
      ),
    },
  ];

  const tableState: AdminTableState = query.isPending
    ? { status: "loading" }
    : query.isError
      ? {
          status: "error",
          message: t("errorMessage"),
          onRetry: () => void query.refetch(),
        }
      : { status: "ready" };

  const totalUncollected = query.data?.meta?.total_uncollected_amount ?? 0;
  const countsByStatus = query.data?.meta?.counts_by_status;

  const filterTabs = TABS.map((tab) => ({
    id: tab,
    label: tStatus(tab),
    count: countsByStatus ? countsByStatus[tab] : undefined,
    href: list.tabHref(tab),
  }));

  const currentItems = query.data?.items ?? [];
  const totalItems = query.data?.meta?.total ?? 0;

  return (
    <AdminPage>
      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 rounded-admin-sm bg-admin-ink px-admin-md py-admin-sm text-admin-body-sm text-admin-surface shadow-admin-overlay transition-all animate-admin-fade-in"
        >
          {toastMessage}
        </div>
      )}

      {/* Page Header */}
      <AdminPageHeader
        title={t("title")}
        description={t("subtitle")}
      />

      {/* Metric Banner: Tổng công nợ chưa thu theo bộ lọc */}
      <section
        aria-label={t("totalUncollectedAmountHint")}
        className="rounded-admin-md border border-admin-danger/30 bg-admin-danger-surface p-admin-md md:p-admin-lg flex flex-col md:flex-row md:items-center justify-between gap-admin-md"
      >
        <div className="flex items-start gap-admin-md">
          <div className="rounded-admin-sm bg-admin-danger/10 p-2 text-admin-danger">
            <Coins size={24} aria-hidden strokeWidth={2} />
          </div>
          <div>
            <span className="text-admin-label-md font-medium text-admin-ink-muted block">
              Tổng công nợ chưa thu theo bộ lọc
            </span>
            <div className="flex items-baseline gap-admin-sm mt-0.5">
              <span className="text-admin-title-lg font-bold text-admin-danger font-admin-sans">
                {formatMoney(totalUncollected)}
              </span>
              <span className="text-admin-body-sm text-admin-ink-muted">
                (chưa thanh toán & trả một phần)
              </span>
            </div>
            <p className="text-admin-body-sm text-admin-ink-subtle mt-1">
              {t("totalUncollectedAmountHint")}
            </p>
          </div>
        </div>

        {/* Action Button: Export CSV */}
        <div className="flex items-center gap-admin-sm self-end md:self-center">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={currentItems.length === 0}
            className={cn(
              adminButtonVariants({ variant: "secondary" }),
              currentItems.length === 0 && "opacity-50 cursor-not-allowed"
            )}
          >
            <Download aria-hidden size={16} strokeWidth={1.75} />
            {selected.size > 0
              ? t("exportCsv", { count: selected.size })
              : t("exportCsvAll")}
          </button>
        </div>
      </section>

      {/* Status Filter Tabs */}
      <AdminFilterTabs
        label={t("statusTabsLabel")}
        tabs={filterTabs}
        activeId={list.tab}
      />

      {/* Filter Bar */}
      <section
        aria-label={t("title")}
        className="flex flex-col gap-admin-sm rounded-admin-md border border-admin-border bg-admin-surface p-admin-md md:p-admin-lg"
      >
        <form
          onSubmit={handleSearchSubmit}
          className="grid grid-cols-1 gap-admin-sm sm:grid-cols-2 lg:grid-cols-12 items-end"
        >
          {/* Keyword Search Input */}
          <div className="flex flex-col gap-1 lg:col-span-5">
            <label
              htmlFor="debt-keyword"
              className="text-admin-label-sm font-medium text-admin-ink-muted"
            >
              {t("filters.keywordLabel")}
            </label>
            <div className="relative">
              <input
                ref={searchInputRef}
                id="debt-keyword"
                type="text"
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
                placeholder={t("filters.keywordPlaceholder")}
                className={cn(
                  "w-full rounded-admin-sm border border-admin-border-strong bg-admin-surface pl-admin-md pr-16 text-admin-body-md text-admin-ink placeholder:text-admin-ink-subtle focus:border-admin-primary focus:outline-none focus:ring-1 focus:ring-admin-primary",
                  ADMIN_CONTROL_HEIGHT_CLASS
                )}
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                <kbd
                  aria-hidden
                  className="rounded border border-admin-border bg-admin-surface-sunken px-1.5 py-0.5 text-[10px] font-medium text-admin-ink-subtle"
                >
                  /
                </kbd>
                <button
                  type="submit"
                  aria-label={t("filters.submitSearch")}
                  className="rounded-admin-sm p-1 text-admin-ink-muted hover:text-admin-ink"
                >
                  <Search size={16} aria-hidden strokeWidth={2} />
                </button>
              </div>
            </div>
          </div>

          {/* Reason Filter Dropdown */}
          <div className="flex flex-col gap-1 lg:col-span-3">
            <label
              htmlFor="filter-reason"
              className="text-admin-label-sm font-medium text-admin-ink-muted"
            >
              {t("filters.reasonLabel")}
            </label>
            <select
              id="filter-reason"
              value={list.filters.reason ?? ""}
              onChange={(e) => list.setFilter("reason", e.target.value)}
              className={cn(
                "w-full rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-sm text-admin-body-md text-admin-ink focus:border-admin-primary focus:outline-none focus:ring-1 focus:ring-admin-primary",
                ADMIN_CONTROL_HEIGHT_CLASS
              )}
            >
              <option value="">{t("filters.reasonAll")}</option>
              {DEBT_REASON_OPTIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {t(`reasons.${r.id}`)}
                </option>
              ))}
            </select>
          </div>

          {/* Organizer Filter Dropdown */}
          <div className="flex flex-col gap-1 lg:col-span-3">
            <label
              htmlFor="filter-organizer"
              className="text-admin-label-sm font-medium text-admin-ink-muted"
            >
              {t("filters.organizerLabel")}
            </label>
            <select
              id="filter-organizer"
              value={list.filters.organizer ?? ""}
              onChange={(e) => list.setFilter("organizer", e.target.value)}
              className={cn(
                "w-full rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-sm text-admin-body-md text-admin-ink focus:border-admin-primary focus:outline-none focus:ring-1 focus:ring-admin-primary",
                ADMIN_CONTROL_HEIGHT_CLASS
              )}
            >
              <option value="">{t("filters.organizerAll")}</option>
              {(query.data?.filter_options?.organizers ?? []).map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          </div>

          {/* Clear Filters Button */}
          <div className="lg:col-span-1 flex justify-end">
            {list.hasFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className={cn(
                  adminButtonVariants({ variant: "ghost" }),
                  "text-admin-ink-muted hover:text-admin-danger"
                )}
                title={t("filters.clearFilters")}
              >
                <RotateCcw size={16} aria-hidden strokeWidth={1.75} />
                <span className="sr-only lg:not-sr-only text-admin-label-sm">
                  Xóa
                </span>
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Main Data Table */}
      <AdminDataTable<DebtRowDto>
        caption={t("table.caption")}
        columns={columns}
        rows={currentItems}
        state={tableState}
        getRowKey={(row) => row.id}
        getRowLabel={(row) => `${row.debt_code} - ${row.organizer_name}`}
        getRowHref={(row) => adminDebtPath(row.id)}
        onPreviewRow={handlePreview}
        activeRowKey={preview?.id}
        sort={{ key: list.sort, direction: list.direction }}
        onSort={(sortKey) => list.toggleSort(sortKey as DebtSortKey)}
        selection={{
          selectedKeys: selected,
          onChange: setSelected,
        }}
        keyboardNavigation={true}
        empty={{
          message: list.hasFilters
            ? t("filteredEmptyMessage")
            : t("emptyMessage"),
          action: list.hasFilters ? (
            <button
              type="button"
              onClick={handleClearFilters}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              {t("filters.clearFilters")}
            </button>
          ) : undefined,
        }}
        phone={{
          fieldColumnIds: ["event", "remaining", "reason"],
          statusColumnId: "status",
        }}
        footer={
          tableState.status === "ready" ? (
            <AdminPagination
              page={list.page}
              pageSize={list.pageSize}
              total={totalItems}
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
        title={preview?.debt_code ?? t("drawer.title")}
        detailHref={preview ? adminDebtPath(preview.id) : ADMIN_ROUTES.debts}
      >
        {preview && (
          <div className="flex flex-col gap-admin-lg">
            {/* Header Status & Code */}
            <div className="flex items-center justify-between border-b border-admin-border pb-admin-md">
              <AdminStatusTag
                tone={DEBT_TONE[preview.status]}
                label={tStatus(preview.status)}
              />
              <span className="text-admin-body-sm text-admin-ink-muted">
                Phát sinh: <AdminDateTime value={preview.created_at || preview.incurred_at} />
              </span>
            </div>

            {/* Financial Overview Cards */}
            <div className="grid grid-cols-3 gap-admin-sm rounded-admin-sm bg-admin-surface-sunken p-admin-md border border-admin-border">
              <div className="flex flex-col">
                <span className="text-[11px] font-medium text-admin-ink-subtle uppercase">
                  Số tiền gốc
                </span>
                <span className="text-admin-body-md font-semibold text-admin-ink mt-0.5">
                  <AdminMoney amount={preview.original_amount ?? preview.amount} />
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[11px] font-medium text-admin-ink-subtle uppercase">
                  Đã trả
                </span>
                <span className="text-admin-body-md font-semibold text-admin-success mt-0.5">
                  <AdminMoney amount={preview.paid_amount} />
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[11px] font-medium text-admin-ink-subtle uppercase">
                  Còn lại
                </span>
                <span className="text-admin-body-md font-bold text-admin-danger mt-0.5">
                  {preview.remaining_amount > 0 ? (
                    <AdminMoney amount={preview.remaining_amount} emphasis />
                  ) : (
                    <AdminMoney amount={0} />
                  )}
                </span>
              </div>
            </div>

            {/* Incurred Reason Detail */}
            <div className="rounded-admin-sm border border-admin-border bg-admin-surface p-admin-md flex flex-col gap-1">
              <span className="text-admin-label-sm font-semibold text-admin-ink">
                Lý do phát sinh công nợ
              </span>
              <p className="text-admin-body-sm text-admin-ink-muted leading-relaxed">
                {preview.reason_detail || "Chưa có mô tả chi tiết lý do."}
              </p>
            </div>

            {/* Reference Details */}
            <dl className="divide-y divide-admin-border text-admin-body-sm">
              <div className="py-2.5 flex justify-between">
                <dt className="text-admin-ink-subtle">Mã công nợ:</dt>
                <dd className="font-admin-mono font-medium text-admin-ink">
                  {preview.debt_code}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-admin-ink-subtle">Ban tổ chức:</dt>
                <dd className="font-medium text-admin-ink text-right max-w-[240px]">
                  {preview.organizer_name}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-admin-ink-subtle">Sự kiện liên quan:</dt>
                <dd className="font-medium text-admin-ink text-right max-w-[240px]">
                  {preview.event_name}
                </dd>
              </div>
              {preview.settlement_number && (
                <div className="py-2.5 flex justify-between">
                  <dt className="text-admin-ink-subtle">Kỳ quyết toán:</dt>
                  <dd>
                    <a
                      href={preview.settlement_id ? adminSettlementPath(preview.settlement_id) : "#"}
                      className="font-admin-mono text-admin-primary hover:underline"
                    >
                      {preview.settlement_number}
                    </a>
                  </dd>
                </div>
              )}
            </dl>

            {/* Quick Actions: Tất toán hoặc Trả theo đợt */}
            {(preview.status === "UNPAID" || preview.status === "PARTIALLY_PAID") && (
              <div className="grid grid-cols-2 gap-admin-sm pt-admin-sm">
                <button
                  type="button"
                  onClick={() => {
                    handleOpenPaymentModal(preview, "PARTIAL");
                  }}
                  className={cn(
                    adminButtonVariants({ variant: "secondary" }),
                    "justify-center"
                  )}
                >
                  <Coins aria-hidden size={16} strokeWidth={2} />
                  Ghi nhận đợt trả
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleOpenPaymentModal(preview, "FULL");
                  }}
                  className={cn(
                    adminButtonVariants({ variant: "primary" }),
                    "justify-center"
                  )}
                >
                  <CheckCircle2 aria-hidden size={16} strokeWidth={2} />
                  Tất toán toàn bộ
                </button>
              </div>
            )}
          </div>
        )}
      </AdminDrawer>

      {/* Record Repayment Modal */}
      {isPaymentModalOpen && paymentTarget && (
        <DebtPaymentModal
          key={`${paymentModalMode}-${paymentTarget.remaining_amount}`}
          isOpen={isPaymentModalOpen}
          debt={paymentTarget}
          initialMode={paymentModalMode}
          onClose={() => setIsPaymentModalOpen(false)}
          onSuccess={(updatedDebt) => {
            setIsPaymentModalOpen(false);
            if (preview?.id === updatedDebt.id) {
              setPreview(updatedDebt);
            }
            showToast("Đã ghi nhận giao dịch thanh toán trả nợ thành công.");
          }}
        />
      )}
    </AdminPage>
  );
}

interface DebtPaymentModalProps {
  isOpen: boolean;
  debt: DebtRowDto;
  initialMode?: "FULL" | "PARTIAL";
  onClose: () => void;
  onSuccess: (updatedDebt: DebtDetailDto) => void;
}

function DebtPaymentModal({
  isOpen,
  debt,
  initialMode = "PARTIAL",
  onClose,
  onSuccess,
}: DebtPaymentModalProps) {
  const tDialog = useTranslations("AdminDebtDetail.dialogs");
  const { formatMoney } = useAdminFormatters();
  const recordMutation = useRecordDebtPayment();

  const [mode, setMode] = useState<"FULL" | "PARTIAL">(initialMode);
  const [amountInput, setAmountInput] = useState(() =>
    initialMode === "FULL" ? String(debt.remaining_amount) : String(Math.round(debt.remaining_amount * 0.5) || debt.remaining_amount)
  );
  const [refCode, setRefCode] = useState("");
  const [transferredAt, setTransferredAt] = useState(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
  });
  const [note, setNote] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const isSubmitting = useRef(false);

  const handleSelectMode = (newMode: "FULL" | "PARTIAL") => {
    setMode(newMode);
    if (newMode === "FULL") {
      setAmountInput(String(debt.remaining_amount));
    } else {
      setAmountInput(String(Math.round(debt.remaining_amount * 0.5) || debt.remaining_amount));
    }
  };

  const handleApplyPreset = (pct: number) => {
    const val = Math.round((debt.remaining_amount * pct) / 100);
    setAmountInput(String(val));
  };

  const paymentAmount = Number(amountInput);
  const remainingAfter = Math.max(0, debt.remaining_amount - paymentAmount);

  const handleSubmitInitial = (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (isNaN(paymentAmount) || paymentAmount <= 0) {
      setErrorMessage("Số tiền thanh toán phải lớn hơn 0.");
      return;
    }
    if (paymentAmount > debt.remaining_amount) {
      setErrorMessage(
        `Số tiền thanh toán (${formatMoney(paymentAmount)}) không được vượt quá số nợ còn lại (${formatMoney(debt.remaining_amount)}).`
      );
      return;
    }
    if (!refCode.trim()) {
      setErrorMessage("Vui lòng nhập mã tham chiếu giao dịch chuyển khoản.");
      return;
    }
    if (!proof && !isMockApiDomain("admin-debts")) {
      setErrorMessage(tDialog("missingProof"));
      return;
    }
    const paidAtMs = new Date(transferredAt).getTime();
    if (!transferredAt || Number.isNaN(paidAtMs) || paidAtMs > Date.now()) {
      setErrorMessage(tDialog("invalidPaidAt"));
      return;
    }

    setIsConfirming(true);
  };

  const handleFinalConfirm = async () => {
    if (isSubmitting.current) return;
    isSubmitting.current = true;

    try {
      const res = await recordMutation.mutateAsync({
        id: debt.id,
        payload: {
          amount: paymentAmount,
          reference_code: refCode.trim(),
          paid_at: new Date(transferredAt).toISOString(),
          note: note.trim() || undefined,
          ...(proof ? { proof } : {}),
        },
      });

      if (res) {
        onSuccess(res);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Đã có lỗi xảy ra.";
      setErrorMessage(message);
      setIsConfirming(false);
    } finally {
      isSubmitting.current = false;
    }
  };

  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={(open) => !open && !recordMutation.isPending && onClose()}
      isDismissable={!recordMutation.isPending}
      className={cn(
        ADMIN_OVERLAY_ROOT_CLASS,
        "fixed inset-0 z-50 flex items-center justify-center bg-admin-ink/40 p-admin-md data-[entering]:animate-admin-fade-in",
      )}
    >
      <Modal className="max-h-[calc(100dvh-2rem)] w-full max-w-[540px] overflow-y-auto rounded-admin-md border border-admin-border-strong bg-admin-surface p-admin-xl shadow-admin-overlay text-admin-ink focus:outline-none animate-admin-fade-in">
        <Dialog role="alertdialog" aria-label="Ghi nhận thanh toán công nợ" className="focus:outline-none">
          <Heading slot="title" className="text-admin-title-sm font-semibold text-admin-ink">
            Ghi nhận thanh toán công nợ
          </Heading>
          <p className="mt-1 text-admin-body-sm text-admin-ink-muted">
            Quản lý thu hồi công nợ theo từng đợt linh hoạt hoặc tất toán dứt điểm 100%.
          </p>

          {/* Mode Selector */}
          <div className="mt-admin-md flex flex-col gap-1.5">
            <span className="text-admin-label-sm font-semibold text-admin-ink">
              Hình thức thanh toán
            </span>
            <div className="grid grid-cols-2 gap-2 rounded-admin-sm bg-admin-surface-sunken p-1 border border-admin-border">
              <button
                type="button"
                onClick={() => handleSelectMode("FULL")}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-admin-sm py-2 px-3 text-admin-label-md font-semibold transition-all",
                  mode === "FULL"
                    ? "bg-admin-surface text-admin-ink shadow-sm border border-admin-border-strong"
                    : "text-admin-ink-muted hover:text-admin-ink"
                )}
              >
                <CheckCircle2 size={16} className={mode === "FULL" ? "text-admin-success" : "text-admin-ink-subtle"} />
                <span>Tất toán toàn bộ</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectMode("PARTIAL")}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-admin-sm py-2 px-3 text-admin-label-md font-semibold transition-all",
                  mode === "PARTIAL"
                    ? "bg-admin-surface text-admin-ink shadow-sm border border-admin-border-strong"
                    : "text-admin-ink-muted hover:text-admin-ink"
                )}
              >
                <Coins size={16} className={mode === "PARTIAL" ? "text-admin-warning" : "text-admin-ink-subtle"} />
                <span>Trả theo đợt</span>
              </button>
            </div>

            {mode === "FULL" ? (
              <div className="rounded-admin-sm bg-admin-success-surface p-admin-sm border border-admin-success/30 text-admin-body-sm text-admin-success flex items-start gap-2">
                <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                <span>Toàn bộ số nợ ({formatMoney(debt.remaining_amount)}) sẽ được tất toán dứt điểm. Trạng thái chuyển sang ĐÃ TRẢ.</span>
              </div>
            ) : (
              <div className="rounded-admin-sm bg-admin-surface-sunken p-admin-sm border border-admin-border text-admin-body-sm text-admin-ink-muted flex items-start gap-2">
                <Coins size={16} className="shrink-0 mt-0.5 text-admin-warning" />
                <span>Ghi nhận một đợt trả nợ. Phần dư nợ còn lại tiếp tục được theo dõi thu hồi.</span>
              </div>
            )}
          </div>

          {/* Debt Summary Badge */}
          <div className="mt-admin-md rounded-admin-sm bg-admin-surface-sunken p-admin-md border border-admin-border text-admin-body-sm flex flex-col gap-1">
            <div className="flex justify-between">
              <span className="text-admin-ink-subtle">Mã công nợ:</span>
              <span className="font-admin-mono font-medium text-admin-ink">{debt.debt_code}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-admin-ink-subtle">Ban tổ chức:</span>
              <span className="font-medium text-admin-ink">{debt.organizer_name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-admin-ink-subtle">Còn lại phải thu:</span>
              <span className="font-bold text-admin-danger font-admin-sans">
                {formatMoney(debt.remaining_amount)}
              </span>
            </div>
          </div>

          {errorMessage && (
            <div className="mt-admin-md">
              <AdminNotice tone="danger" message={errorMessage} />
            </div>
          )}

          {!isConfirming ? (
            <form onSubmit={handleSubmitInitial} className="mt-admin-lg flex flex-col gap-admin-md">
              {/* Presets for Partial Mode */}
              {mode === "PARTIAL" && (
                <div className="flex flex-col gap-1">
                  <span className="text-admin-label-sm font-medium text-admin-ink-muted">
                    Gợi ý số tiền nhanh:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[25, 50, 75, 100].map((pct) => {
                      const val = Math.round((debt.remaining_amount * pct) / 100);
                      return (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => handleApplyPreset(pct)}
                          className={cn(
                            "rounded-admin-sm border px-2.5 py-1 text-admin-label-sm font-medium transition-colors",
                            paymentAmount === val
                              ? "border-admin-primary bg-admin-primary text-admin-surface"
                              : "border-admin-border-strong bg-admin-surface text-admin-ink hover:bg-admin-surface-sunken"
                          )}
                        >
                          {pct === 100 ? "Toàn bộ" : `${pct}%`} ({formatMoney(val)})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Payment Amount */}
              <div className="flex flex-col gap-1">
                <label htmlFor="pay-amount" className="text-admin-label-md text-admin-ink font-medium">
                  Số tiền thực trả đợt này (VND) <span className="text-admin-danger">*</span>
                </label>
                <input
                  id="pay-amount"
                  name="amount"
                  type="number"
                  min={1}
                  max={debt.remaining_amount}
                  value={amountInput}
                  disabled={mode === "FULL"}
                  onChange={(e) => setAmountInput(e.target.value)}
                  required
                  className={cn(
                    "h-admin-control rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md font-admin-sans text-admin-body-md text-admin-ink focus:border-admin-primary focus:outline-none focus:ring-1 focus:ring-admin-primary",
                    mode === "FULL" && "bg-admin-surface-sunken opacity-90 cursor-not-allowed"
                  )}
                />
                <span className="text-admin-body-sm text-admin-ink-subtle">
                  Tối đa số nợ còn lại: {formatMoney(debt.remaining_amount)}
                </span>
              </div>

              {/* Live Projection Box */}
              <div className="rounded-admin-sm border border-admin-border bg-admin-surface-sunken p-admin-md text-admin-body-sm flex flex-col gap-1.5">
                <span className="font-semibold text-admin-ink">
                  Dự kiến sau khi ghi nhận:
                </span>
                <div className="flex justify-between items-center text-admin-ink-muted">
                  <span>Số tiền trả đợt này:</span>
                  <strong className="text-admin-ink font-admin-sans">
                    {formatMoney(paymentAmount > 0 ? paymentAmount : 0)}
                  </strong>
                </div>
                <div className="flex justify-between items-center text-admin-ink-muted">
                  <span>Số nợ còn lại sau đợt:</span>
                  <strong className={cn("font-admin-sans", remainingAfter > 0 ? "text-admin-danger" : "text-admin-success")}>
                    {formatMoney(remainingAfter)}
                  </strong>
                </div>
                <div className="flex justify-between items-center text-admin-ink-muted">
                  <span>Trạng thái công nợ:</span>
                  <span className={cn("font-semibold", remainingAfter === 0 ? "text-admin-success" : "text-admin-warning")}>
                    {remainingAfter === 0 ? "ĐÃ TRẢ (Tất toán xong)" : "ĐÃ TRẢ MỘT PHẦN"}
                  </span>
                </div>
              </div>

              {/* Reference Code */}
              <div className="flex flex-col gap-1">
                <label htmlFor="pay-ref" className="text-admin-label-md text-admin-ink font-medium">
                  Mã tham chiếu giao dịch (Số bút toán) <span className="text-admin-danger">*</span>
                </label>
                <input
                  id="pay-ref"
                  name="referenceCode"
                  type="text"
                  value={refCode}
                  onChange={(e) => setRefCode(e.target.value)}
                  placeholder="Ví dụ: VCB261015091234 hoặc FT261022987654"
                  required
                  className="h-admin-control rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md font-admin-mono text-admin-code-md text-admin-ink focus:border-admin-primary focus:outline-none focus:ring-1 focus:ring-admin-primary"
                />
              </div>

              {/* Transferred At */}
              <div className="flex flex-col gap-1">
                <label htmlFor="pay-time" className="text-admin-label-md text-admin-ink font-medium">
                  Thời điểm thanh toán <span className="text-admin-danger">*</span>
                </label>
                <input
                  id="pay-time"
                  name="transferredAt"
                  type="datetime-local"
                  value={transferredAt}
                  onChange={(e) => setTransferredAt(e.target.value)}
                  required
                  className="h-admin-control rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md font-admin-sans text-admin-body-md text-admin-ink focus:border-admin-primary focus:outline-none focus:ring-1 focus:ring-admin-primary"
                />
              </div>

              {/* Note */}
              <div className="flex flex-col gap-1">
                <label htmlFor="pay-note" className="text-admin-label-md text-admin-ink font-medium">
                  Ghi chú
                </label>
                <textarea
                  id="pay-note"
                  name="note"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ghi chú đợt thanh toán..."
                  className="rounded-admin-sm border border-admin-border-strong bg-admin-surface p-admin-md text-admin-body-md text-admin-ink focus:border-admin-primary focus:outline-none focus:ring-1 focus:ring-admin-primary"
                />
              </div>

              {/* Transfer receipt */}
              <div className="flex flex-col gap-1">
                <label htmlFor="pay-note-proof" className="text-admin-label-md text-admin-ink font-medium">
                  {tDialog("proofLabel")}
                </label>
                <input
                  id="pay-note-proof"
                  name="proof"
                  type="file"
                  accept="image/jpeg,image/png,application/pdf"
                  onChange={(e) => setProof(e.target.files?.[0] ?? null)}
                  aria-describedby="pay-note-proof-hint"
                  className="text-admin-body-md text-admin-ink file:mr-admin-md file:rounded-admin-sm file:border file:border-admin-border-strong file:bg-admin-surface file:px-admin-md file:py-1 file:text-admin-body-md"
                />
                <p id="pay-note-proof-hint" className="text-admin-body-sm text-admin-ink-muted">
                  {tDialog("proofHint")}
                </p>
              </div>

              <div className="mt-admin-md flex justify-end gap-admin-sm">
                <button
                  type="button"
                  onClick={onClose}
                  className={adminButtonVariants({ variant: "secondary" })}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className={adminButtonVariants({ variant: "primary" })}
                >
                  Tiếp tục xác nhận
                </button>
              </div>
            </form>
          ) : (
            /* Confirmation Step with Real Figures */
            <div className="mt-admin-lg flex flex-col gap-admin-md">
              <div className="rounded-admin-sm bg-admin-warning/10 border border-admin-warning/30 p-admin-md text-admin-body-sm text-admin-ink">
                <p className="font-semibold text-admin-warning mb-1">
                  Xác nhận hệ quả tài chính:
                </p>
                <ul className="list-disc list-inside space-y-1 text-admin-ink-muted">
                  <li>
                    Hình thức:{" "}
                    <strong className="text-admin-ink font-semibold">
                      {mode === "FULL" ? "TẤT TOÁN TOÀN BỘ" : "TRẢ THEO ĐỢT"}
                    </strong>
                  </li>
                  <li>
                    Ghi nhận thanh toán:{" "}
                    <strong className="text-admin-ink font-admin-sans">
                      {formatMoney(paymentAmount)}
                    </strong>
                  </li>
                  <li>
                    Số nợ còn lại sau thanh toán:{" "}
                    <strong className="text-admin-danger font-admin-sans">
                      {formatMoney(remainingAfter)}
                    </strong>
                  </li>
                  <li>
                    Trạng thái mới:{" "}
                    <strong className={remainingAfter === 0 ? "text-admin-success" : "text-admin-warning"}>
                      {remainingAfter === 0 ? "ĐÃ TRẢ (PAID)" : "ĐÃ TRẢ MỘT PHẦN (PARTIALLY_PAID)"}
                    </strong>
                  </li>
                </ul>
              </div>

              <div className="flex justify-end gap-admin-sm pt-admin-sm">
                <button
                  type="button"
                  onClick={() => setIsConfirming(false)}
                  disabled={recordMutation.isPending}
                  className={adminButtonVariants({ variant: "secondary" })}
                >
                  Quay lại
                </button>
                <button
                  type="button"
                  onClick={handleFinalConfirm}
                  disabled={recordMutation.isPending}
                  className={cn(
                    adminButtonVariants({ variant: "primary" }),
                    recordMutation.isPending && "opacity-50 cursor-not-allowed"
                  )}
                >
                  {recordMutation.isPending ? "Đang ghi nhận..." : "Xác nhận ghi nhận"}
                </button>
              </div>
            </div>
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
