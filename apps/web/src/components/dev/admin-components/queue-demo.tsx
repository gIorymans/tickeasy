"use client";

import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";
import { AdminCode, AdminDateTime, AdminEmptyValue, AdminSlaDue } from "@/components/admin/ui/admin-cells";
import { adminButtonVariants, ADMIN_CONTROL_HEIGHT_CLASS } from "@/components/admin/ui/admin-button-variants";
import { AdminDataTable, type AdminColumn, type AdminTableState } from "@/components/admin/ui/admin-data-table";
import { AdminDrawer } from "@/components/admin/ui/admin-drawer";
import { AdminFilterTabs } from "@/components/admin/ui/admin-filter-tabs";
import { AdminPagination } from "@/components/admin/ui/admin-pagination";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { useAdminListParams } from "@/hooks/use-admin-list-params";
import { useOrganizerApplicationCounts, useOrganizerApplications } from "@/hooks/use-admin-review";
import { useCurrentPlatformStaff } from "@/hooks/use-admin-session";
import { downloadCsv } from "@/lib/admin/csv";
import { ORGANIZER_APPLICATION_TONE } from "@/lib/admin/status";
import { cn } from "@/lib/cn";
import { DEFAULT_SLA_DUE_SOON_HOURS } from "@/lib/admin/sla";
import { APPLICATION_QUEUE_TABS, type ApplicationSortKey } from "@/services/admin-organizer-application-service";
import type { OrganizationType, OrganizerApplicationRow } from "@/types/admin";
import { DEV_REVIEW_PATH } from "./dev-paths";

// Dev tool, not a product screen: headers and labels are Vietnamese only (TASK 04 owns the real queue).
const TABS = APPLICATION_QUEUE_TABS;
const SORTS: readonly ApplicationSortKey[] = ["slaDueAt", "submittedAt", "legalName"];
const TYPE_LABEL: Record<OrganizationType, string> = { INDIVIDUAL: "Cá nhân", BUSINESS: "Doanh nghiệp" };

/**
 * Organizer application queue built from the shared parts: status tabs with counts, filters,
 * sortable table, paging, export-only selection, quick-look drawer and `j`/`k`/`Enter`.
 * Everything that defines the view lives in the query string.
 */
export function QueueDemo() {
  const tStatus = useTranslations("AdminStatus.organizerApplication");
  const tTable = useTranslations("AdminUi.table");
  const { formatDateTime } = useAdminFormatters();
  const list = useAdminListParams({
    tabs: TABS,
    defaultTab: "SUBMITTED",
    sorts: SORTS,
    defaultSort: "slaDueAt",
    defaultDirection: "asc",
    filterKeys: ["q", "type"],
  });
  const typeFilter = list.filters.type === "INDIVIDUAL" || list.filters.type === "BUSINESS" ? list.filters.type : null;
  const query = useOrganizerApplications({
    status: list.tab,
    keyword: list.filters.q ?? "",
    type: typeFilter,
    sort: list.sort,
    direction: list.direction,
    page: list.page,
    pageSize: list.pageSize,
  });
  const currentAdminId = useCurrentPlatformStaff()?.accountId ?? null;
  const counts = useOrganizerApplicationCounts({ keyword: list.filters.q ?? "", type: typeFilter });
  const [forcedState, setForcedState] = useState<"none" | "loading" | "error">("none");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [exportedCount, setExportedCount] = useState<number | null>(null);
  // The last previewed row stays set while the drawer closes, so its title does not blank out.
  const [preview, setPreview] = useState<OrganizerApplicationRow | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const keywordId = useId();
  const typeId = useId();

  const rows = query.data?.rows ?? [];
  const total = query.data?.total ?? 0;
  const dueSoonHours = DEFAULT_SLA_DUE_SOON_HOURS;
  // Selection only counts rows of the current view; switching tab or page leaves nothing hidden selected.
  const selectedRows = rows.filter((row) => selected.has(row.id));

  const tableState: AdminTableState =
    forcedState === "loading" || (query.isPending && forcedState === "none")
      ? { status: "loading" }
      : forcedState === "error" || query.isError
        ? {
            status: "error",
            message: "Chưa tải được danh sách hồ sơ. Kiểm tra kết nối mạng rồi thử lại.",
            onRetry: () => {
              setForcedState("none");
              void query.refetch();
            },
          }
        : { status: "ready" };

  const columns: AdminColumn<OrganizerApplicationRow>[] = [
    { id: "legalName", header: "Tên pháp lý", sortKey: "legalName", cell: (row) => row.legalName },
    { id: "type", header: "Loại", isSecondary: true, cell: (row) => (row.orgType ? TYPE_LABEL[row.orgType] : "") },
    { id: "taxCode", header: "Mã số thuế", cell: (row) => <AdminCode value={row.taxCode} /> },
    {
      id: "submittedAt",
      header: "Ngày nộp",
      sortKey: "submittedAt",
      align: "end",
      isSecondary: true,
      cell: (row) => <AdminDateTime value={row.submittedAt} />,
    },
    {
      id: "slaDueAt",
      header: "Hạn SLA",
      sortKey: "slaDueAt",
      align: "end",
      cell: (row) => (
        <AdminSlaDue dueAt={row.slaDueAt} dueSoonHours={dueSoonHours} nowMs={query.dataUpdatedAt} />
      ),
    },
    {
      id: "assignee",
      header: "Người xử lý",
      cell: (row) =>
        row.assignee === null ? (
          <AdminEmptyValue />
        ) : row.assignee.accountId === currentAdminId ? (
          tTable("mine")
        ) : (
          row.assignee.name
        ),
    },
    {
      id: "status",
      header: "Trạng thái",
      cell: (row) => <AdminStatusTag tone={ORGANIZER_APPLICATION_TONE[row.status]} label={tStatus(row.status)} />,
    },
  ];

  const applyKeyword = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get("q");
    list.setFilter("q", typeof value === "string" ? value : "");
  };

  const exportSelected = () => {
    const picked = selectedRows;
    downloadCsv(
      "ho-so-ban-to-chuc.csv",
      ["Tên pháp lý", "Loại", "Mã số thuế", "Ngày nộp", "Trạng thái"],
      picked.map((row) => [
        row.legalName,
        (row.orgType ? TYPE_LABEL[row.orgType] : ""),
        row.taxCode ?? "",
        (row.submittedAt ? formatDateTime(row.submittedAt) : ""),
        tStatus(row.status),
      ]),
    );
    setExportedCount(picked.length);
  };

  return (
    <section className="flex flex-col gap-admin-lg">
      <div className="flex flex-col gap-admin-xs">
        <h2 className="text-admin-title-md text-admin-ink">Bảng, tab lọc, phân trang, drawer</h2>
        <p className="text-admin-body-sm text-admin-ink-muted">
          Phím j / k di chuyển giữa các dòng, Enter mở bản ghi. Tab, bộ lọc, sắp xếp và trang nằm trên URL.
        </p>
      </div>

      <AdminFilterTabs
        label="Trạng thái hồ sơ"
        activeId={list.tab}
        tabs={TABS.map((tab) => ({
          id: tab,
          label: tStatus(tab),
          count: counts.data?.[tab],
          href: list.tabHref(tab),
        }))}
      />

      <div className="flex flex-wrap items-end gap-admin-md">
        <form key={list.filters.q} onSubmit={applyKeyword} role="search" className="flex flex-col gap-admin-xs">
          <label htmlFor={keywordId} className="text-admin-label-md text-admin-ink-muted">
            Tên pháp lý hoặc mã số thuế
          </label>
          <div className="flex gap-admin-sm">
            <input
              id={keywordId}
              name="q"
              type="search"
              defaultValue={list.filters.q}
              className={cn(
                "w-full min-w-0 rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info md:w-admin-decision-panel max-md:text-[16px]",
                ADMIN_CONTROL_HEIGHT_CLASS,
              )}
            />
            <button type="submit" className={adminButtonVariants({ variant: "secondary" })}>
              Lọc
            </button>
          </div>
        </form>
        <div className="flex flex-col gap-admin-xs">
          <label htmlFor={typeId} className="text-admin-label-md text-admin-ink-muted">
            Loại
          </label>
          <select
            id={typeId}
            value={typeFilter ?? ""}
            onChange={(event) => list.setFilter("type", event.target.value)}
            className={cn(
              "rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-sm text-admin-body-md text-admin-ink",
              ADMIN_CONTROL_HEIGHT_CLASS,
            )}
          >
            <option value="">Tất cả</option>
            <option value="INDIVIDUAL">{TYPE_LABEL.INDIVIDUAL}</option>
            <option value="BUSINESS">{TYPE_LABEL.BUSINESS}</option>
          </select>
        </div>
        <fieldset className="flex flex-col gap-admin-xs">
          <legend className="mb-admin-xs text-admin-label-md text-admin-ink-muted">Giả lập trạng thái bảng</legend>
          <div className="flex gap-admin-xs">
            {(["none", "loading", "error"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={forcedState === value}
                onClick={() => setForcedState(value)}
                className={cn(adminButtonVariants({ variant: "ghost" }), forcedState === value && "bg-admin-table-header")}
              >
                {{ none: "Dữ liệu", loading: "Đang tải", error: "Lỗi" }[value]}
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      {selectedRows.length > 0 && (
        <div className="flex flex-wrap items-center gap-admin-md rounded-admin-md border border-admin-border bg-admin-surface p-admin-md">
          <p className="text-admin-body-md text-admin-ink">{tTable("selected", { count: selectedRows.length })}</p>
          <button type="button" onClick={exportSelected} className={adminButtonVariants({ variant: "secondary" })}>
            {tTable("exportCsv")}
          </button>
          <button type="button" onClick={() => setSelected(new Set())} className={adminButtonVariants({ variant: "ghost" })}>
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
        caption="Hồ sơ ban tổ chức"
        columns={columns}
        rows={rows}
        state={tableState}
        getRowKey={(row) => row.id}
        getRowLabel={(row) => row.legalName}
        getRowHref={(row) => `${DEV_REVIEW_PATH}?id=${row.id}`}
        onPreviewRow={(row) => {
          setPreview(row);
          setIsPreviewOpen(true);
        }}
        activeRowKey={isPreviewOpen ? (preview?.id ?? null) : null}
        isMine={(row) => currentAdminId !== null && row.assignee?.accountId === currentAdminId}
        sort={{ key: list.sort, direction: list.direction }}
        onSort={(key) => {
          const next = SORTS.find((item) => item === key);
          if (next) list.toggleSort(next);
        }}
        selection={{ selectedKeys: selected, onChange: setSelected }}
        empty={
          list.hasFilters
            ? {
                message: tTable("filteredEmpty"),
                action: (
                  <button type="button" onClick={list.clearFilters} className={adminButtonVariants({ variant: "secondary" })}>
                    {tTable("clearFilters")}
                  </button>
                ),
              }
            : { message: "Không còn hồ sơ ở trạng thái này." }
        }
        phone={{ statusColumnId: "status", fieldColumnIds: ["taxCode", "slaDueAt", "assignee"] }}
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
        detailHref={preview ? `${DEV_REVIEW_PATH}?id=${preview.id}` : DEV_REVIEW_PATH}
      >
        {preview && (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-admin-lg gap-y-admin-md text-admin-body-md">
            <dt className="text-admin-ink-muted">Trạng thái</dt>
            <dd>
              <AdminStatusTag tone={ORGANIZER_APPLICATION_TONE[preview.status]} label={tStatus(preview.status)} />
            </dd>
            <dt className="text-admin-ink-muted">Loại</dt>
            <dd>{(preview.orgType ? TYPE_LABEL[preview.orgType] : "")}</dd>
            <dt className="text-admin-ink-muted">Mã số thuế</dt>
            <dd className="group/row">
              <AdminCode value={preview.taxCode} />
            </dd>
            <dt className="text-admin-ink-muted">Ngày nộp</dt>
            <dd>
              <AdminDateTime value={preview.submittedAt} />
            </dd>
            <dt className="text-admin-ink-muted">Hạn SLA</dt>
            <dd>
              <AdminSlaDue dueAt={preview.slaDueAt} dueSoonHours={dueSoonHours} nowMs={query.dataUpdatedAt} />
            </dd>
            <dt className="text-admin-ink-muted">Email liên hệ</dt>
            <dd className="break-all">{preview.contactEmail}</dd>
          </dl>
        )}
      </AdminDrawer>
    </section>
  );
}
