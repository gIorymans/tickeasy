"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useState, type FormEvent } from "react";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import { useSupplementFieldList } from "@/components/admin/ui/admin-application-labels";
import { AdminCode, AdminDateTime, AdminEmptyValue, AdminSlaDue } from "@/components/admin/ui/admin-cells";
import { adminButtonVariants, ADMIN_CONTROL_HEIGHT_CLASS } from "@/components/admin/ui/admin-button-variants";
import { AdminDataTable, type AdminColumn, type AdminTableState } from "@/components/admin/ui/admin-data-table";
import { AdminDrawer } from "@/components/admin/ui/admin-drawer";
import { AdminFilterTabs } from "@/components/admin/ui/admin-filter-tabs";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { AdminPagination } from "@/components/admin/ui/admin-pagination";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { ADMIN_ROUTES, adminLegalChangePath } from "@/config/admin-routes";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { useAdminListParams } from "@/hooks/use-admin-list-params";
import { useAdminQueueCounts } from "@/hooks/use-admin-queue-counts";
import { useDecideLegalChange, useLegalChangeCounts, useLegalChanges } from "@/hooks/use-admin-review";
import { useCurrentPlatformStaff } from "@/hooks/use-admin-session";
import { downloadCsv } from "@/lib/admin/csv";
import { DEFAULT_SLA_DUE_SOON_HOURS } from "@/lib/admin/sla";
import { LEGAL_CHANGE_TONE, LEGAL_CHANGE_TYPE_TONE } from "@/lib/admin/status";
import { cn } from "@/lib/cn";
import {
  LEGAL_CHANGE_QUEUE_TABS,
  type AssigneeFilter,
  type LegalChangeListFilters,
  type LegalChangeSortKey,
} from "@/services/admin-legal-change-service";
import type { LegalChangeRow, LegalChangeSupplementField } from "@/types/admin";
import { useLegalChangeErrorMessage } from "./use-legal-change-error-message";
import { useAdminErrorMessage } from "@/components/admin/ui/use-admin-error-message";

const SORTS: readonly LegalChangeSortKey[] = ["slaDueAt", "submittedAt"];
const FILTER_KEYS = ["q", "from", "to", "assignee"] as const;

/** Only an unclaimed request waiting in the queue can be claimed. */
function isClaimable(row: LegalChangeRow): boolean {
  return row.status === "SUBMITTED" && row.assignee === null;
}

/**
 * Screen Hàng đợi thay đổi pháp lý và tài khoản nhận tiền (TASK 06), backed by Identity
 * `GET /api/v1/admin/organization-change-requests`.
 * Responsive, keyboard navigation (j/k/Enter), SLA order, URL state, status counts, claim,
 * quick-look drawer, and CSV export of the selected rows.
 */
export function LegalChangesPage() {
  const describeLoadError = useAdminErrorMessage();
  const tPages = useTranslations("AdminPages");
  const t = useTranslations("AdminLegalChanges");
  const tStatus = useTranslations("AdminStatus.legalChange");
  const tTable = useTranslations("AdminUi.table");
  const { formatDateTime } = useAdminFormatters();
  const errorMessage = useLegalChangeErrorMessage();
  const fieldList = useSupplementFieldList();
  const currentAdminId = useCurrentPlatformStaff()?.accountId ?? null;

  const list = useAdminListParams({
    tabs: LEGAL_CHANGE_QUEUE_TABS,
    defaultTab: "SUBMITTED",
    sorts: SORTS,
    defaultSort: "slaDueAt",
    defaultDirection: "asc",
    filterKeys: FILTER_KEYS,
  });

  const assigneeFilter: AssigneeFilter =
    list.filters.assignee === "mine" || list.filters.assignee === "others" || list.filters.assignee === "unassigned"
      ? list.filters.assignee
      : "all";

  const filters: LegalChangeListFilters = {
    keyword: list.filters.q ?? "",
    fromDate: list.filters.from || null,
    toDate: list.filters.to || null,
    assignee: assigneeFilter,
  };
  const query = useLegalChanges({
    ...filters,
    status: list.tab,
    sort: list.sort,
    direction: list.direction,
    page: list.page,
    pageSize: list.pageSize,
  });
  const counts = useLegalChangeCounts(filters);
  const queueCounts = useAdminQueueCounts();
  const decideMutation = useDecideLegalChange();

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [exportedCount, setExportedCount] = useState<number | null>(null);
  const [preview, setPreview] = useState<LegalChangeRow | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "info" | "danger"; message: string } | null>(null);

  // Debounced search state
  const filterQ = list.filters.q ?? "";
  const [prevFilterQ, setPrevFilterQ] = useState(filterQ);
  const [keywordInput, setKeywordInput] = useState(filterQ);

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
  const fromId = useId();
  const toId = useId();
  const assigneeId = useId();

  const rows = query.data?.rows ?? [];
  const total = query.data?.total ?? 0;
  const selectedRows = rows.filter((row) => selected.has(row.id));
  const isMine = (row: LegalChangeRow) => currentAdminId !== null && row.assignee?.accountId === currentAdminId;

  const pendingCount =
    queueCounts.data?.legalChanges?.pending ?? (counts.data ? counts.data.SUBMITTED + counts.data.REVIEWING : 0);
  const overdueCount = queueCounts.data?.legalChanges?.overdue ?? 0;

  const changedFieldsLabel = (row: LegalChangeRow) =>
    fieldList(row.changedFields as LegalChangeSupplementField[]);

  const handleClaim = async (row: LegalChangeRow) => {
    setClaimingId(row.id);
    setNotice(null);
    try {
      const claimed = await decideMutation.mutateAsync({ id: row.id, decision: { kind: "claim" } });
      setNotice({ tone: "info", message: t("claimSuccess", { name: row.legalName }) });
      if (preview?.id === row.id) setPreview(claimed);
    } catch (error) {
      setNotice({ tone: "danger", message: errorMessage(error) });
    } finally {
      setClaimingId(null);
    }
  };

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (keywordInput !== (list.filters.q ?? "")) {
      list.setFilter("q", keywordInput);
    }
  };

  const exportSelected = () => {
    const targetRows = selectedRows.length > 0 ? selectedRows : rows;
    if (targetRows.length === 0) return;

    downloadCsv(
      t("csvFileName"),
      [
        t("csvHeaders.organization"),
        t("csvHeaders.taxCode"),
        t("csvHeaders.changeType"),
        t("csvHeaders.changedFields"),
        t("csvHeaders.submittedAt"),
        t("csvHeaders.slaDueAt"),
        t("csvHeaders.assignee"),
        t("csvHeaders.status"),
      ],
      targetRows.map((row) => [
        row.legalName,
        row.taxCode ?? "",
        t(`types.${row.changeType}`),
        changedFieldsLabel(row),
        formatDateTime(row.submittedAt),
        row.slaDueAt ? formatDateTime(row.slaDueAt) : "",
        row.assignee ? row.assignee.name : "",
        tStatus(row.status),
      ]),
    );
    setExportedCount(targetRows.length);
    setTimeout(() => setExportedCount(null), 4000);
  };

  const tableState: AdminTableState = query.isPending
    ? { status: "loading" }
    : query.isError
      ? {
          status: "error",
          message: describeLoadError(query.error, t("errorMessage")),
          onRetry: () => void query.refetch(),
        }
      : { status: "ready" };

  const assigneeCell = (row: LegalChangeRow) => {
    if (row.assignee === null) return <AdminEmptyValue />;
    if (isMine(row)) return <span className="font-medium text-admin-ink">{tTable("mine")}</span>;
    return row.assignee.name;
  };

  const columns: AdminColumn<LegalChangeRow>[] = [
    {
      id: "legalName",
      header: t("columns.organization"),
      cell: (row) => <span className="block truncate font-medium">{row.legalName}</span>,
    },
    {
      id: "taxCode",
      header: t("columns.taxCode"),
      isSecondary: true,
      cell: (row) => <AdminCode value={row.taxCode} />,
    },
    {
      id: "changeType",
      header: t("columns.changeType"),
      cell: (row) => (
        <AdminStatusTag tone={LEGAL_CHANGE_TYPE_TONE[row.changeType]} label={t(`types.${row.changeType}`)} />
      ),
    },
    {
      id: "submittedAt",
      header: t("columns.submittedAt"),
      sortKey: "submittedAt",
      align: "end",
      isSecondary: true,
      cell: (row) => <AdminDateTime value={row.submittedAt} />,
    },
    {
      id: "slaDueAt",
      header: t("columns.slaDueAt"),
      sortKey: "slaDueAt",
      align: "end",
      cell: (row) => (
        <AdminSlaDue dueAt={row.slaDueAt} dueSoonHours={DEFAULT_SLA_DUE_SOON_HOURS} nowMs={query.dataUpdatedAt} />
      ),
    },
    {
      id: "assignee",
      header: t("columns.assignee"),
      cell: assigneeCell,
    },
    {
      id: "status",
      header: t("columns.status"),
      cell: (row) => <AdminStatusTag tone={LEGAL_CHANGE_TONE[row.status]} label={tStatus(row.status)} />,
    },
    {
      id: "actions",
      header: t("columns.actions"),
      align: "end",
      cell: (row) => {
        if (!isClaimable(row)) return null;
        return (
          <button
            type="button"
            disabled={claimingId !== null}
            onClick={(event) => {
              event.stopPropagation();
              void handleClaim(row);
            }}
            className={cn(adminButtonVariants({ variant: "secondary" }), "h-7 px-2.5 text-admin-label-sm")}
          >
            {claimingId === row.id ? t("claiming") : t("claim")}
          </button>
        );
      },
    },
  ];

  const selectClassName = cn(
    "rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info",
    ADMIN_CONTROL_HEIGHT_CLASS,
  );

  return (
    <AdminPage>
      <AdminPageHeader
        title={tPages("legalChanges")}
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
              {t("dismiss")}
            </button>
          }
        />
      )}

      <AdminFilterTabs
        label={t("statusTabsLabel")}
        activeId={list.tab}
        tabs={LEGAL_CHANGE_QUEUE_TABS.map((tab) => ({
          id: tab,
          label: tStatus(tab),
          count: counts.data?.[tab],
          href: list.tabHref(tab),
        }))}
      />

      <div className="flex flex-wrap items-end gap-admin-md">
        <form onSubmit={handleSearchSubmit} role="search" className="flex flex-col gap-admin-xs">
          <label htmlFor={keywordId} className="text-admin-label-md text-admin-ink-muted">
            {t("filters.keywordLabel")}
          </label>
          <div className="flex gap-admin-sm">
            <input
              id={keywordId}
              name="q"
              type="search"
              maxLength={100}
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

        <div className="flex flex-col gap-admin-xs">
          <label htmlFor={fromId} className="text-admin-label-md text-admin-ink-muted">
            {t("filters.dateFrom")}
          </label>
          <input
            id={fromId}
            type="date"
            value={list.filters.from ?? ""}
            max={list.filters.to || undefined}
            onChange={(event) => list.setFilter("from", event.target.value)}
            className={selectClassName}
          />
        </div>

        <div className="flex flex-col gap-admin-xs">
          <label htmlFor={toId} className="text-admin-label-md text-admin-ink-muted">
            {t("filters.dateTo")}
          </label>
          <input
            id={toId}
            type="date"
            value={list.filters.to ?? ""}
            min={list.filters.from || undefined}
            onChange={(event) => list.setFilter("to", event.target.value)}
            className={selectClassName}
          />
        </div>

        <div className="flex flex-col gap-admin-xs">
          <label htmlFor={assigneeId} className="text-admin-label-md text-admin-ink-muted">
            {t("filters.assigneeLabel")}
          </label>
          <select
            id={assigneeId}
            value={list.filters.assignee ?? ""}
            onChange={(event) => list.setFilter("assignee", event.target.value)}
            className={selectClassName}
          >
            <option value="">{t("filters.assigneeAll")}</option>
            <option value="mine">{t("filters.assigneeMine")}</option>
            <option value="others">{t("filters.assigneeOthers")}</option>
            <option value="unassigned">{t("filters.assigneeUnassigned")}</option>
          </select>
        </div>

        {list.hasFilters && (
          <button type="button" onClick={list.clearFilters} className={adminButtonVariants({ variant: "ghost" })}>
            {t("filters.clearFilters")}
          </button>
        )}
      </div>

      {selectedRows.length > 0 && (
        <div className="flex flex-wrap items-center gap-admin-md rounded-admin-md border border-admin-border bg-admin-surface p-admin-md">
          <p className="text-admin-body-md text-admin-ink">{tTable("selected", { count: selectedRows.length })}</p>
          <button type="button" onClick={exportSelected} className={adminButtonVariants({ variant: "secondary" })}>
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

      {exportedCount !== null && (
        <p role="status" className="text-admin-body-sm text-admin-ink-muted">
          {tTable("exported", { count: exportedCount })}
        </p>
      )}

      <AdminDataTable
        caption={tPages("legalChanges")}
        columns={columns}
        rows={rows}
        state={tableState}
        getRowKey={(row) => row.id}
        getRowLabel={(row) => row.legalName}
        getRowHref={(row) => adminLegalChangePath(row.id)}
        onPreviewRow={(row) => {
          setPreview(row);
          setIsPreviewOpen(true);
        }}
        activeRowKey={isPreviewOpen ? (preview?.id ?? null) : null}
        isMine={isMine}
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
        phone={{ statusColumnId: "status", fieldColumnIds: ["changeType", "slaDueAt", "assignee"] }}
        keyboardNavigation
        footer={
          total > 0 ? (
            <AdminPagination
              page={list.page}
              pageSize={list.pageSize}
              total={total}
              onPageChange={list.setPage}
              onPageSizeChange={list.setPageSize}
            />
          ) : null
        }
      />

      <AdminDrawer
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        title={preview?.legalName ?? ""}
        detailHref={preview ? adminLegalChangePath(preview.id) : ADMIN_ROUTES.legalChanges}
      >
        {preview && (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-admin-lg gap-y-admin-md text-admin-body-md">
            <dt className="text-admin-ink-muted">{t("drawer.status")}</dt>
            <dd>
              <AdminStatusTag tone={LEGAL_CHANGE_TONE[preview.status]} label={tStatus(preview.status)} />
            </dd>
            <dt className="text-admin-ink-muted">{t("drawer.changeType")}</dt>
            <dd>
              <AdminStatusTag
                tone={LEGAL_CHANGE_TYPE_TONE[preview.changeType]}
                label={t(`types.${preview.changeType}`)}
              />
            </dd>
            <dt className="text-admin-ink-muted">{t("drawer.changedFields")}</dt>
            <dd className="break-words">
              {preview.changedFields.length > 0 ? changedFieldsLabel(preview) : <AdminEmptyValue />}
            </dd>
            <dt className="text-admin-ink-muted">{t("drawer.taxCode")}</dt>
            <dd className="group/row">
              <AdminCode value={preview.taxCode} />
            </dd>
            <dt className="text-admin-ink-muted">{t("drawer.requester")}</dt>
            <dd>{preview.requester ? preview.requester.name : <AdminEmptyValue />}</dd>
            <dt className="text-admin-ink-muted">{t("drawer.submittedAt")}</dt>
            <dd>
              <AdminDateTime value={preview.submittedAt} />
            </dd>
            <dt className="text-admin-ink-muted">{t("drawer.slaDueAt")}</dt>
            <dd>
              <AdminSlaDue
                dueAt={preview.slaDueAt}
                dueSoonHours={DEFAULT_SLA_DUE_SOON_HOURS}
                nowMs={query.dataUpdatedAt}
              />
            </dd>
            <dt className="text-admin-ink-muted">{t("drawer.assignee")}</dt>
            <dd>
              {preview.assignee ? (
                assigneeCell(preview)
              ) : (
                <span className="text-admin-ink-muted">{t("drawer.unassigned")}</span>
              )}
            </dd>
            {preview.supplementDeadlineAt && (
              <>
                <dt className="text-admin-ink-muted">{t("drawer.supplementDeadline")}</dt>
                <dd>
                  <AdminDateTime value={preview.supplementDeadlineAt} />
                </dd>
              </>
            )}
          </dl>
        )}
      </AdminDrawer>
    </AdminPage>
  );
}
