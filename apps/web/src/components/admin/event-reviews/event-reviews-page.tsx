"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useState, type FormEvent } from "react";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import {
  AdminCode,
  AdminDateTime,
  AdminEmptyValue,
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
import { ADMIN_ROUTES, adminEventReviewPath } from "@/config/admin-routes";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { useAdminListParams } from "@/hooks/use-admin-list-params";
import { useAdminQueueCounts } from "@/hooks/use-admin-queue-counts";
import { useCurrentPlatformStaff } from "@/hooks/use-admin-session";
import {
  useDecideEventReview,
  useEventReviews,
} from "@/hooks/use-admin-review";
import { downloadCsv } from "@/lib/admin/csv";
import { EVENT_REVIEW_TONE, EVENT_REVIEW_TYPE_TONE } from "@/lib/admin/status";
import { cn } from "@/lib/cn";
import type { AssigneeFilter } from "@/mocks/admin-review.mock";
import type {
  EventReviewRowDto,
  EventReviewSortKey,
  EventReviewStatus,
} from "@/types/admin";

type QueueTab = EventReviewStatus;
const TABS: readonly QueueTab[] = ["NEW_SUBMITTED", "CHANGE_SUBMITTED", "APPROVED", "REJECTED"];
const SORTS: readonly EventReviewSortKey[] = [
  "nearestPerformanceAt",
  "submittedAt",
  "eventName",
  "organizerName",
];
const FILTER_KEYS = ["q", "organizer", "category", "city", "from", "to", "assignee"] as const;

const CATEGORY_OPTIONS = [
  { value: "am-nhac", labelVi: "Âm nhạc", labelEn: "Music" },
  { value: "san-khau", labelVi: "Sân khấu", labelEn: "Theatre" },
  { value: "the-thao", labelVi: "Thể thao", labelEn: "Sports" },
  { value: "hoi-thao", labelVi: "Hội thảo", labelEn: "Conferences" },
  { value: "trien-lam", labelVi: "Triển lãm", labelEn: "Exhibitions" },
  { value: "le-hoi", labelVi: "Lễ hội", labelEn: "Festivals" },
  { value: "hai-kich", labelVi: "Hài kịch", labelEn: "Comedy" },
] as const;

const CITY_OPTIONS = [
  { value: "HCM", labelVi: "TP. Hồ Chí Minh", labelEn: "Ho Chi Minh City" },
  { value: "HN", labelVi: "Hà Nội", labelEn: "Hanoi" },
  { value: "DN", labelVi: "Đà Nẵng", labelEn: "Da Nang" },
  { value: "CT", labelVi: "Cần Thơ", labelEn: "Can Tho" },
] as const;

/**
 * Screen Hàng đợi duyệt sự kiện (TASK 07).
 * Fast-track implementation with full design system adherence:
 * status tabs with badge counts, multi-field filters, debounced search,
 * sorting by nearest performance or submission date, quick-claim mutation,
 * 480px quick-look drawer, keyboard navigation, and CSV export.
 */
export function EventReviewsPage() {
  const tPages = useTranslations("AdminPages");
  const t = useTranslations("AdminEventReviews");
  const tStatus = useTranslations("AdminStatus.eventReview");
  const tTable = useTranslations("AdminUi.table");
  const { formatDateTime, formatMoney } = useAdminFormatters();

  const list = useAdminListParams({
    tabs: TABS,
    defaultTab: "NEW_SUBMITTED",
    sorts: SORTS,
    defaultSort: "nearestPerformanceAt",
    defaultDirection: "asc",
    filterKeys: FILTER_KEYS,
  });

  const assigneeFilter: AssigneeFilter =
    list.filters.assignee === "mine" ||
    list.filters.assignee === "others" ||
    list.filters.assignee === "unassigned"
      ? (list.filters.assignee as AssigneeFilter)
      : "all";

  const query = useEventReviews({
    status: list.tab,
    keyword: list.filters.q ?? "",
    organizer: list.filters.organizer ?? null,
    category: list.filters.category ?? null,
    city: list.filters.city ?? null,
    fromDate: list.filters.from ?? null,
    toDate: list.filters.to ?? null,
    assignee: assigneeFilter,
    sort: list.sort,
    direction: list.direction,
    page: list.page,
    pageSize: list.pageSize,
  });

  const queueCounts = useAdminQueueCounts();
  const decideMutation = useDecideEventReview();
  const currentAdmin = useCurrentPlatformStaff();
  const isMine = (row: Pick<EventReviewRowDto, "assignee">) =>
    currentAdmin !== undefined && row.assignee?.account_id === currentAdmin.accountId;

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [exportedCount, setExportedCount] = useState<number | null>(null);
  const [preview, setPreview] = useState<EventReviewRowDto | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "info" | "danger"; message: string } | null>(null);

  // Debounced search state for keyword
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

  // Debounced search state for organizer
  const filterOrganizer = list.filters.organizer ?? "";
  const [prevFilterOrg, setPrevFilterOrg] = useState(filterOrganizer);
  const [organizerInput, setOrganizerInput] = useState(filterOrganizer);

  if (filterOrganizer !== prevFilterOrg) {
    setPrevFilterOrg(filterOrganizer);
    setOrganizerInput(filterOrganizer);
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      if (organizerInput !== (list.filters.organizer ?? "")) {
        list.setFilter("organizer", organizerInput);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [organizerInput, list]);

  const keywordId = useId();
  const organizerId = useId();
  const categoryId = useId();
  const cityId = useId();
  const fromId = useId();
  const toId = useId();
  const assigneeId = useId();

  const rows = query.data?.data ?? [];
  const meta = query.data?.meta;
  const selectedRows = rows.filter((row) => selected.has(row.id));

  // Queue count for figure description under header
  const pendingCount =
    queueCounts.data?.eventReviews?.pending ??
    ((meta?.counts_by_status.NEW_SUBMITTED ?? 0) + (meta?.counts_by_status.CHANGE_SUBMITTED ?? 0));

  const handleClaim = async (row: EventReviewRowDto) => {
    setClaimingId(row.id);
    try {
      await decideMutation.mutateAsync({ id: row.id, decision: { kind: "claim" } });
      setNotice({ tone: "info", message: t("claimSuccess", { name: row.event_name }) });
      if (preview?.id === row.id) {
        setPreview((prev) =>
          prev && currentAdmin
            ? { ...prev, assignee: { account_id: currentAdmin.accountId, name: currentAdmin.name } }
            : prev,
        );
      }
    } catch {
      setNotice({ tone: "danger", message: t("claimFailed") });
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
        t("csvHeaders.eventName"),
        t("csvHeaders.eventCode"),
        t("csvHeaders.organizer"),
        t("csvHeaders.reviewType"),
        t("csvHeaders.category"),
        t("csvHeaders.city"),
        t("csvHeaders.submittedAt"),
        t("csvHeaders.nearestPerformanceAt"),
        t("csvHeaders.assignee"),
        t("csvHeaders.status"),
      ],
      targetRows.map((row) => [
        row.event_name,
        row.id,
        row.organizer_name,
        t(`types.${row.review_type}`),
        row.category_name,
        row.city_name,
        formatDateTime(row.submitted_at),
        formatDateTime(row.nearest_performance_at),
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
          message: t("errorMessage"),
          onRetry: () => void query.refetch(),
        }
      : { status: "ready" };

  const columns: AdminColumn<EventReviewRowDto>[] = [
    {
      id: "eventName",
      header: t("columns.eventName"),
      sortKey: "eventName",
      cell: (row) => (
        <span className="inline-flex max-w-full items-center gap-admin-xs">
          <span className="truncate font-medium">{row.event_name}</span>
          {row.sale_start_at && (
            <span
              className="inline-flex shrink-0 items-center rounded-admin-sm bg-admin-info-surface px-1.5 py-0.5 text-admin-label-sm font-medium text-admin-info"
              title={t("saleStartPrefix", { date: formatDateTime(row.sale_start_at) })}
            >
              {t("saleStartPrefix", { date: formatDateTime(row.sale_start_at) })}
            </span>
          )}
        </span>
      ),
    },
    {
      id: "organizer",
      header: t("columns.organizer"),
      sortKey: "organizerName",
      cell: (row) => <span className="truncate">{row.organizer_name}</span>,
    },
    {
      id: "reviewType",
      header: t("columns.reviewType"),
      cell: (row) => (
        <AdminStatusTag
          tone={EVENT_REVIEW_TYPE_TONE[row.review_type]}
          label={t(`types.${row.review_type}`)}
        />
      ),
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
      id: "nearestPerformanceAt",
      header: t("columns.nearestPerformanceAt"),
      sortKey: "nearestPerformanceAt",
      align: "end",
      cell: (row) => <AdminDateTime value={row.nearest_performance_at} />,
    },
    {
      id: "assignee",
      header: t("columns.assignee"),
      cell: (row) => (
        <span>
          {row.assignee === null ? (
            <AdminEmptyValue />
          ) : isMine(row) ? (
            <span className="font-medium text-admin-ink">{tTable("mine")}</span>
          ) : (
            row.assignee.name
          )}
        </span>
      ),
    },
    {
      id: "status",
      header: t("columns.status"),
      cell: (row) => (
        <AdminStatusTag tone={EVENT_REVIEW_TONE[row.status]} label={tStatus(row.status)} />
      ),
    },
    {
      id: "actions",
      header: t("columns.actions"),
      align: "end",
      cell: (row) => {
        if (
          row.assignee === null &&
          (row.status === "NEW_SUBMITTED" || row.status === "CHANGE_SUBMITTED")
        ) {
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

  return (
    <AdminPage>
      <AdminPageHeader
        title={tPages("eventReviews")}
        description={t("summary", { pending: pendingCount })}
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

        {/* Organizer filter */}
        <div className="flex flex-col gap-admin-xs">
          <label htmlFor={organizerId} className="text-admin-label-md text-admin-ink-muted">
            {t("filters.organizerLabel")}
          </label>
          <input
            id={organizerId}
            type="search"
            value={organizerInput}
            onChange={(event) => setOrganizerInput(event.target.value)}
            placeholder={t("filters.organizerPlaceholder")}
            className={cn(
              "rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info max-md:text-[16px]",
              ADMIN_CONTROL_HEIGHT_CLASS,
            )}
          />
        </div>

        {/* Category select */}
        <div className="flex flex-col gap-admin-xs">
          <label htmlFor={categoryId} className="text-admin-label-md text-admin-ink-muted">
            {t("filters.categoryLabel")}
          </label>
          <select
            id={categoryId}
            value={list.filters.category ?? ""}
            onChange={(event) => list.setFilter("category", event.target.value)}
            className={cn(
              "rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info",
              ADMIN_CONTROL_HEIGHT_CLASS,
            )}
          >
            <option value="">{t("filters.categoryAll")}</option>
            {CATEGORY_OPTIONS.map((cat) => (
              <option key={cat.value} value={cat.value}>
                {cat.labelVi}
              </option>
            ))}
          </select>
        </div>

        {/* City select */}
        <div className="flex flex-col gap-admin-xs">
          <label htmlFor={cityId} className="text-admin-label-md text-admin-ink-muted">
            {t("filters.cityLabel")}
          </label>
          <select
            id={cityId}
            value={list.filters.city ?? ""}
            onChange={(event) => list.setFilter("city", event.target.value)}
            className={cn(
              "rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info",
              ADMIN_CONTROL_HEIGHT_CLASS,
            )}
          >
            <option value="">{t("filters.cityAll")}</option>
            {CITY_OPTIONS.map((city) => (
              <option key={city.value} value={city.value}>
                {city.labelVi}
              </option>
            ))}
          </select>
        </div>

        {/* Date From */}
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
              "rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info",
              ADMIN_CONTROL_HEIGHT_CLASS,
            )}
          />
        </div>

        {/* Date To */}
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
              "rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info",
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
              "rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info",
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
        caption={tPages("eventReviews")}
        columns={columns}
        rows={rows}
        state={tableState}
        getRowKey={(row) => row.id}
        getRowLabel={(row) => row.event_name}
        getRowHref={(row) => adminEventReviewPath(row.id)}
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
        phone={{
          statusColumnId: "status",
          fieldColumnIds: ["reviewType", "nearestPerformanceAt", "assignee"],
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

      {/* Quick-look drawer (480px) */}
      <AdminDrawer
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        title={preview?.event_name ?? ""}
        detailHref={preview ? adminEventReviewPath(preview.id) : ADMIN_ROUTES.eventReviews}
      >
        {preview && (
          <div className="flex flex-col gap-admin-lg">
            {preview.change_summary && (
              <AdminNotice
                tone="warning"
                message={preview.change_summary}
              />
            )}

            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-admin-lg gap-y-admin-md text-admin-body-md">
              <dt className="text-admin-ink-muted">{t("drawer.status")}</dt>
              <dd>
                <AdminStatusTag
                  tone={EVENT_REVIEW_TONE[preview.status]}
                  label={tStatus(preview.status)}
                />
              </dd>
              <dt className="text-admin-ink-muted">{t("drawer.reviewType")}</dt>
              <dd>
                <AdminStatusTag
                  tone={EVENT_REVIEW_TYPE_TONE[preview.review_type]}
                  label={t(`types.${preview.review_type}`)}
                />
              </dd>
              <dt className="text-admin-ink-muted">{t("drawer.eventCode")}</dt>
              <dd className="group/row">
                <AdminCode value={preview.id} />
              </dd>
              <dt className="text-admin-ink-muted">{t("drawer.organizer")}</dt>
              <dd className="font-medium">{preview.organizer_name}</dd>
              <dt className="text-admin-ink-muted">{t("drawer.category")}</dt>
              <dd>{preview.category_name}</dd>
              <dt className="text-admin-ink-muted">{t("drawer.venue")}</dt>
              <dd>{preview.venue_name}, {preview.city_name}</dd>
              <dt className="text-admin-ink-muted">{t("drawer.submittedAt")}</dt>
              <dd>
                <AdminDateTime value={preview.submitted_at} />
              </dd>
              <dt className="text-admin-ink-muted">{t("drawer.nearestPerformance")}</dt>
              <dd>
                <AdminDateTime value={preview.nearest_performance_at} />
              </dd>
              {preview.sale_start_at && (
                <>
                  <dt className="text-admin-ink-muted">{t("drawer.saleStart")}</dt>
                  <dd>
                    <AdminDateTime value={preview.sale_start_at} />
                  </dd>
                </>
              )}
              <dt className="text-admin-ink-muted">{t("drawer.sessionCount")}</dt>
              <dd>{preview.session_count}</dd>
              <dt className="text-admin-ink-muted">{t("drawer.totalCapacity")}</dt>
              <dd>{preview.total_capacity.toLocaleString()}</dd>
              <dt className="text-admin-ink-muted">{t("drawer.priceRange")}</dt>
              <dd>
                {formatMoney(preview.min_price)} – {formatMoney(preview.max_price)}
              </dd>
              <dt className="text-admin-ink-muted">{t("drawer.assignee")}</dt>
              <dd>
                {preview.assignee ? (
                  isMine(preview) ? (
                    <span className="font-medium text-admin-ink">{tTable("mine")}</span>
                  ) : (
                    preview.assignee.name
                  )
                ) : (
                  <span className="text-admin-ink-muted">{t("drawer.unassigned")}</span>
                )}
              </dd>
            </dl>
          </div>
        )}
      </AdminDrawer>
    </AdminPage>
  );
}
