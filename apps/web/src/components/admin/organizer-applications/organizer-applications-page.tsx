"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useState, type FormEvent } from "react";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import { AdminCode, AdminDateTime, AdminEmptyValue, AdminSlaDue } from "@/components/admin/ui/admin-cells";
import { adminButtonVariants, ADMIN_CONTROL_HEIGHT_CLASS } from "@/components/admin/ui/admin-button-variants";
import { AdminDataTable, type AdminColumn, type AdminTableState } from "@/components/admin/ui/admin-data-table";
import { AdminDrawer } from "@/components/admin/ui/admin-drawer";
import { AdminFilterTabs } from "@/components/admin/ui/admin-filter-tabs";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { AdminPagination } from "@/components/admin/ui/admin-pagination";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { useAdminListParams } from "@/hooks/use-admin-list-params";
import { useAdminQueueCounts } from "@/hooks/use-admin-queue-counts";
import {
  useDecideOrganizerApplication,
  useOrganizerApplications,
  useSystemParameters,
} from "@/hooks/use-admin-review";
import { downloadCsv } from "@/lib/admin/csv";
import { ORGANIZER_APPLICATION_TONE } from "@/lib/admin/status";
import { cn } from "@/lib/cn";
import { MOCK_CURRENT_ADMIN, type ApplicationSortKey, type AssigneeFilter } from "@/mocks/admin-review.mock";
import type { OrganizationType, OrganizerApplicationRowDto, OrganizerApplicationStatus } from "@/types/admin";

type QueueTab = Exclude<OrganizerApplicationStatus, "DRAFT">;
const TABS: readonly QueueTab[] = ["SUBMITTED", "REVIEWING", "NEEDS_INFO", "APPROVED", "REJECTED", "EXPIRED"];
const SORTS: readonly ApplicationSortKey[] = ["slaDueAt", "submittedAt", "legalName"];
const FILTER_KEYS = ["q", "type", "from", "to", "assignee"] as const;

/**
 * Screen Hàng đợi hồ sơ ban tổ chức (TASK 04).
 * Fully responsive, keyboard navigation (j/k/Enter), SLA sorting, 2-way URL state sync,
 * status counts, claim mutation, quick-look drawer, and multi-row CSV export.
 */
export function OrganizerApplicationsPage() {
  const tPages = useTranslations("AdminPages");
  const t = useTranslations("AdminOrganizerApplications");
  const tStatus = useTranslations("AdminStatus.organizerApplication");
  const tTable = useTranslations("AdminUi.table");
  const { formatDateTime } = useAdminFormatters();

  const list = useAdminListParams({
    tabs: TABS,
    defaultTab: "SUBMITTED",
    sorts: SORTS,
    defaultSort: "slaDueAt",
    defaultDirection: "asc",
    filterKeys: FILTER_KEYS,
  });

  const typeFilter = list.filters.type === "INDIVIDUAL" || list.filters.type === "BUSINESS" ? list.filters.type : null;
  const fromDate = list.filters.from || null;
  const toDate = list.filters.to || null;
  const assigneeFilter: AssigneeFilter =
    list.filters.assignee === "mine" ||
    list.filters.assignee === "others" ||
    list.filters.assignee === "unassigned"
      ? (list.filters.assignee as AssigneeFilter)
      : "all";

  const query = useOrganizerApplications({
    status: list.tab,
    keyword: list.filters.q ?? "",
    type: typeFilter,
    fromDate,
    toDate,
    assignee: assigneeFilter,
    sort: list.sort,
    direction: list.direction,
    page: list.page,
    pageSize: list.pageSize,
  });

  const parameters = useSystemParameters();
  const queueCounts = useAdminQueueCounts();
  const decideMutation = useDecideOrganizerApplication();

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [exportedCount, setExportedCount] = useState<number | null>(null);
  const [preview, setPreview] = useState<OrganizerApplicationRowDto | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "info" | "danger"; message: string } | null>(null);

  // Debounced search state
  const [keywordInput, setKeywordInput] = useState(list.filters.q ?? "");

  // Sync keyword input when query param changes externally (e.g. back navigation or clear filters)
  useEffect(() => {
    setKeywordInput(list.filters.q ?? "");
  }, [list.filters.q]);

  // Debounce search input changes
  useEffect(() => {
    const timer = setTimeout(() => {
      if (keywordInput !== (list.filters.q ?? "")) {
        list.setFilter("q", keywordInput);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [keywordInput, list]);

  const keywordId = useId();
  const typeId = useId();
  const fromId = useId();
  const toId = useId();
  const assigneeId = useId();

  const rows = query.data?.data ?? [];
  const meta = query.data?.meta;
  const dueSoonHours = parameters.data?.slaDueSoonHours ?? 24;
  const selectedRows = rows.filter((row) => selected.has(row.id));

  // Queue counts for figure description under header
  const pendingCount = queueCounts.data?.organizerApplications.pending ?? (meta?.counts_by_status.SUBMITTED ?? 12);
  const overdueCount = queueCounts.data?.organizerApplications.overdue ?? 3;

  const tableState: AdminTableState = query.isPending
    ? { status: "loading" }
    : query.isError
      ? {
          status: "error",
          message: t("errorMessage"),
          onRetry: () => void query.refetch(),
        }
      : { status: "ready" };

  const handleClaim = async (row: OrganizerApplicationRowDto) => {
    setClaimingId(row.id);
    setNotice(null);
    try {
      await decideMutation.mutateAsync({ id: row.id, decision: { kind: "claim" } });
      setNotice({
        tone: "info",
        message: t("claimSuccess", { name: row.legal_name }),
      });
      if (preview?.id === row.id) {
        setPreview((prev) => (prev ? { ...prev, assignee: MOCK_CURRENT_ADMIN, status: "REVIEWING" } : null));
      }
    } catch {
      setNotice({
        tone: "danger",
        message: t("claimFailed"),
      });
    } finally {
      setClaimingId(null);
    }
  };

  const columns: AdminColumn<OrganizerApplicationRowDto>[] = [
    {
      id: "legalName",
      header: t("columns.legalName"),
      sortKey: "legalName",
      cell: (row) => (
        <span className="inline-flex max-w-full items-center gap-admin-xs">
          <span className="truncate">{row.legal_name}</span>
          {row.submission_count > 1 && (
            <span
              className="inline-flex shrink-0 items-center rounded-admin-sm bg-admin-warning-surface px-1.5 py-0.5 text-admin-label-sm font-medium text-admin-warning"
              title={t("resubmissionBadge", { count: row.submission_count })}
            >
              {t("resubmissionBadge", { count: row.submission_count })}
            </span>
          )}
        </span>
      ),
    },
    {
      id: "type",
      header: t("columns.type"),
      isSecondary: true,
      cell: (row) => (row.org_type === "INDIVIDUAL" ? t("filters.typeIndividual") : t("filters.typeBusiness")),
    },
    {
      id: "taxCode",
      header: t("columns.taxCode"),
      cell: (row) => <AdminCode value={row.tax_code} />,
    },
    {
      id: "submittedAt",
      header: t("columns.submittedAt"),
      sortKey: "submittedAt",
      align: "end",
      isSecondary: true,
      cell: (row) => <AdminDateTime value={row.submitted_at} />,
    },
    {
      id: "slaDueAt",
      header: t("columns.slaDueAt"),
      sortKey: "slaDueAt",
      align: "end",
      cell: (row) => (
        <AdminSlaDue dueAt={row.sla_due_at} dueSoonHours={dueSoonHours} nowMs={query.dataUpdatedAt} />
      ),
    },
    {
      id: "assignee",
      header: t("columns.assignee"),
      cell: (row) => (
        <div className="flex flex-col">
          <span>
            {row.assignee === null ? (
              <AdminEmptyValue />
            ) : row.assignee.account_id === MOCK_CURRENT_ADMIN.account_id ? (
              <span className="font-medium text-admin-ink">{tTable("mine")}</span>
            ) : (
              row.assignee.name
            )}
          </span>
          {row.submission_count > 1 && row.previous_assignee && (
            <span className="text-admin-label-sm text-admin-ink-muted">
              {t("previousAssignee", { name: row.previous_assignee.name })}
            </span>
          )}
        </div>
      ),
    },
    {
      id: "status",
      header: t("columns.status"),
      cell: (row) => <AdminStatusTag tone={ORGANIZER_APPLICATION_TONE[row.status]} label={tStatus(row.status)} />,
    },
    {
      id: "actions",
      header: t("columns.actions"),
      align: "end",
      cell: (row) => {
        if (row.assignee === null && (row.status === "SUBMITTED" || row.status === "REVIEWING")) {
          const isClaimingThis = claimingId === row.id;
          return (
            <button
              type="button"
              disabled={claimingId !== null}
              onClick={(event) => {
                event.stopPropagation();
                void handleClaim(row);
              }}
              className={cn(
                adminButtonVariants({ variant: "secondary" }),
                "h-7 px-2.5 text-admin-label-sm",
              )}
            >
              {isClaimingThis ? t("claiming") : t("claim")}
            </button>
          );
        }
        return null;
      },
    },
  ];

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (keywordInput !== (list.filters.q ?? "")) {
      list.setFilter("q", keywordInput);
    }
  };

  const exportSelected = () => {
    const picked = selectedRows;
    downloadCsv(
      t("csvFileName"),
      [
        t("csvHeaders.legalName"),
        t("csvHeaders.type"),
        t("csvHeaders.taxCode"),
        t("csvHeaders.submittedAt"),
        t("csvHeaders.slaDueAt"),
        t("csvHeaders.assignee"),
        t("csvHeaders.status"),
      ],
      picked.map((row) => [
        row.legal_name,
        row.org_type === "INDIVIDUAL" ? t("filters.typeIndividual") : t("filters.typeBusiness"),
        row.tax_code ?? "",
        formatDateTime(row.submitted_at),
        row.sla_due_at ? formatDateTime(row.sla_due_at) : "",
        row.assignee ? row.assignee.name : "",
        tStatus(row.status),
      ]),
    );
    setExportedCount(picked.length);
  };

  return (
    <AdminPage>
      <AdminPageHeader
        title={tPages("organizerApplications")}
        description={t("summary", { pending: pendingCount, overdue: overdueCount })}
      />

      {notice && (
        <AdminNotice
          tone={notice.tone}
          message={notice.message}
          action={
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-admin-label-sm underline hover:no-underline"
            >
              {tTable("clearSelection") === "Bỏ chọn" ? "Đóng" : "Dismiss"}
            </button>
          }
        />
      )}

      {/* Status filter tabs with badge counts */}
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

      {/* Filter toolbar */}
      <div className="flex flex-wrap items-end gap-admin-md">
        {/* Debounced keyword search */}
        <form onSubmit={handleSearchSubmit} role="search" className="flex flex-col gap-admin-xs">
          <label htmlFor={keywordId} className="text-admin-label-md text-admin-ink-muted">
            {t("filters.keywordLabel")}
          </label>
          <div className="flex gap-admin-sm">
            <input
              id={keywordId}
              name="q"
              type="search"
              value={keywordInput}
              onChange={(event) => setKeywordInput(event.target.value)}
              placeholder={t("filters.keywordPlaceholder")}
              className={cn(
                "w-full min-w-0 rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info md:w-admin-decision-panel max-md:text-[16px]",
                ADMIN_CONTROL_HEIGHT_CLASS,
              )}
            />
            <button type="submit" className={adminButtonVariants({ variant: "secondary" })}>
              {t("filters.submitSearch")}
            </button>
          </div>
        </form>

        {/* Organization type filter */}
        <div className="flex flex-col gap-admin-xs">
          <label htmlFor={typeId} className="text-admin-label-md text-admin-ink-muted">
            {t("filters.typeLabel")}
          </label>
          <select
            id={typeId}
            value={typeFilter ?? ""}
            onChange={(event) => list.setFilter("type", event.target.value)}
            className={cn(
              "rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-sm text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info",
              ADMIN_CONTROL_HEIGHT_CLASS,
            )}
          >
            <option value="">{t("filters.typeAll")}</option>
            <option value="INDIVIDUAL">{t("filters.typeIndividual")}</option>
            <option value="BUSINESS">{t("filters.typeBusiness")}</option>
          </select>
        </div>

        {/* Date range filter: From */}
        <div className="flex flex-col gap-admin-xs">
          <label htmlFor={fromId} className="text-admin-label-md text-admin-ink-muted">
            {t("filters.dateFrom")}
          </label>
          <input
            id={fromId}
            type="date"
            value={list.filters.from ?? ""}
            onChange={(event) => list.setFilter("from", event.target.value)}
            className={cn(
              "rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-sm text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info",
              ADMIN_CONTROL_HEIGHT_CLASS,
            )}
          />
        </div>

        {/* Date range filter: To */}
        <div className="flex flex-col gap-admin-xs">
          <label htmlFor={toId} className="text-admin-label-md text-admin-ink-muted">
            {t("filters.dateTo")}
          </label>
          <input
            id={toId}
            type="date"
            value={list.filters.to ?? ""}
            onChange={(event) => list.setFilter("to", event.target.value)}
            className={cn(
              "rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-sm text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info",
              ADMIN_CONTROL_HEIGHT_CLASS,
            )}
          />
        </div>

        {/* Assignee filter */}
        <div className="flex flex-col gap-admin-xs">
          <label htmlFor={assigneeId} className="text-admin-label-md text-admin-ink-muted">
            {t("filters.assigneeLabel")}
          </label>
          <select
            id={assigneeId}
            value={list.filters.assignee ?? ""}
            onChange={(event) => list.setFilter("assignee", event.target.value)}
            className={cn(
              "rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-sm text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info",
              ADMIN_CONTROL_HEIGHT_CLASS,
            )}
          >
            <option value="">{t("filters.assigneeAll")}</option>
            <option value="mine">{t("filters.assigneeMine")}</option>
            <option value="others">{t("filters.assigneeOthers")}</option>
            <option value="unassigned">{t("filters.assigneeUnassigned")}</option>
          </select>
        </div>

        {/* Clear filters button */}
        {list.hasFilters && (
          <button
            type="button"
            onClick={list.clearFilters}
            className={adminButtonVariants({ variant: "ghost" })}
          >
            {t("filters.clearFilters")}
          </button>
        )}
      </div>

      {/* Selection toolbar for CSV export */}
      {selectedRows.length > 0 && (
        <div className="flex flex-wrap items-center gap-admin-md rounded-admin-md border border-admin-border bg-admin-surface p-admin-md">
          <p className="text-admin-body-md text-admin-ink">
            {tTable("selected", { count: selectedRows.length })}
          </p>
          <button
            type="button"
            onClick={exportSelected}
            className={adminButtonVariants({ variant: "secondary" })}
          >
            {tTable("exportCsv")}
          </button>
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            className={adminButtonVariants({ variant: "ghost" })}
          >
            {tTable("clearSelection")}
          </button>
        </div>
      )}

      {/* Export notification */}
      {exportedCount !== null && (
        <p role="status" className="text-admin-body-sm text-admin-ink-muted">
          {tTable("exported", { count: exportedCount })}
        </p>
      )}

      {/* Main data table */}
      <AdminDataTable
        caption={tPages("organizerApplications")}
        columns={columns}
        rows={rows}
        state={tableState}
        getRowKey={(row) => row.id}
        getRowLabel={(row) => row.legal_name}
        getRowHref={(row) => `/admin/organizer-applications/${row.id}`}
        onPreviewRow={(row) => {
          setPreview(row);
          setIsPreviewOpen(true);
        }}
        activeRowKey={isPreviewOpen ? (preview?.id ?? null) : null}
        isMine={(row) => row.assignee?.account_id === MOCK_CURRENT_ADMIN.account_id}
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
        phone={{ statusColumnId: "status", fieldColumnIds: ["taxCode", "slaDueAt", "assignee"] }}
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

      {/* Quick-look drawer (480px) */}
      <AdminDrawer
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        title={preview?.legal_name ?? ""}
        detailHref={preview ? `/admin/organizer-applications/${preview.id}` : "/admin/organizer-applications"}
      >
        {preview && (
          <div className="flex flex-col gap-admin-lg">
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-admin-lg gap-y-admin-md text-admin-body-md">
              <dt className="text-admin-ink-muted">{t("drawer.status")}</dt>
              <dd>
                <AdminStatusTag
                  tone={ORGANIZER_APPLICATION_TONE[preview.status]}
                  label={tStatus(preview.status)}
                />
              </dd>
              <dt className="text-admin-ink-muted">{t("drawer.type")}</dt>
              <dd>
                {preview.org_type === "INDIVIDUAL"
                  ? t("filters.typeIndividual")
                  : t("filters.typeBusiness")}
              </dd>
              <dt className="text-admin-ink-muted">{t("drawer.taxCode")}</dt>
              <dd className="group/row">
                <AdminCode value={preview.tax_code} />
              </dd>
              <dt className="text-admin-ink-muted">{t("drawer.submittedAt")}</dt>
              <dd>
                <AdminDateTime value={preview.submitted_at} />
              </dd>
              <dt className="text-admin-ink-muted">{t("drawer.slaDueAt")}</dt>
              <dd>
                <AdminSlaDue
                  dueAt={preview.sla_due_at}
                  dueSoonHours={dueSoonHours}
                  nowMs={query.dataUpdatedAt}
                />
              </dd>
              <dt className="text-admin-ink-muted">{t("drawer.assignee")}</dt>
              <dd>
                {preview.assignee === null ? (
                  <span className="text-admin-ink-muted">{t("drawer.unassigned")}</span>
                ) : preview.assignee.account_id === MOCK_CURRENT_ADMIN.account_id ? (
                  <span className="font-medium text-admin-ink">{tTable("mine")}</span>
                ) : (
                  preview.assignee.name
                )}
              </dd>
              {preview.submission_count > 1 && preview.previous_assignee && (
                <>
                  <dt className="text-admin-ink-muted">{t("drawer.previousAssignee")}</dt>
                  <dd>{preview.previous_assignee.name}</dd>
                </>
              )}
              <dt className="text-admin-ink-muted">{t("drawer.submissionCount")}</dt>
              <dd className="text-admin-number-md">
                {preview.submission_count > 1 ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span>{preview.submission_count}</span>
                    <span className="rounded-admin-sm bg-admin-warning-surface px-1.5 py-0.5 text-admin-label-sm font-medium text-admin-warning">
                      {t("resubmissionBadge", { count: preview.submission_count })}
                    </span>
                  </span>
                ) : (
                  preview.submission_count
                )}
              </dd>
              <dt className="text-admin-ink-muted">{t("drawer.contactEmail")}</dt>
              <dd className="break-all">{preview.contact_email}</dd>
            </dl>

            {/* Quick claim inside drawer if unassigned */}
            {preview.assignee === null &&
              (preview.status === "SUBMITTED" || preview.status === "REVIEWING") && (
                <div className="border-t border-admin-border pt-admin-md">
                  <button
                    type="button"
                    disabled={claimingId !== null}
                    onClick={() => void handleClaim(preview)}
                    className={adminButtonVariants({ variant: "primary" })}
                  >
                    {claimingId === preview.id ? t("claiming") : t("claim")}
                  </button>
                </div>
              )}
          </div>
        )}
      </AdminDrawer>
    </AdminPage>
  );
}
