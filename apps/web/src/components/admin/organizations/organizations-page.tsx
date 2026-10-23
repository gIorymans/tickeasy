"use client";

import { useTranslations } from "next-intl";
import { useId, useRef, useState, type FormEvent } from "react";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import { ADMIN_CONTROL_HEIGHT_CLASS, adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminCode, AdminEmptyValue, AdminMoney } from "@/components/admin/ui/admin-cells";
import { AdminDataTable, type AdminColumn, type AdminTableState } from "@/components/admin/ui/admin-data-table";
import { AdminDrawer } from "@/components/admin/ui/admin-drawer";
import { AdminFilterTabs } from "@/components/admin/ui/admin-filter-tabs";
import { AdminPagination } from "@/components/admin/ui/admin-pagination";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { ADMIN_ROUTES, adminOrganizationPath } from "@/config/admin-routes";
import { useAdminListParams } from "@/hooks/use-admin-list-params";
import { useOrganizations } from "@/hooks/use-admin-organizations";
import { useFocusShortcut } from "@/hooks/use-focus-shortcut";
import { ORGANIZATION_TONE } from "@/lib/admin/status";
import { cn } from "@/lib/cn";
import type { OrganizationRowDto, OrganizationSortKey, OrganizationStatus } from "@/types/admin";
import { OrganizationFeeRate } from "./organization-fee-rate";
import { OrganizationPreview } from "./organization-preview";

const TABS: readonly OrganizationStatus[] = ["ACTIVE", "SUSPENDED"];
const SORTS: readonly OrganizationSortKey[] = ["legalName", "onSaleEvents", "unpaidDebt", "createdAt"];
const FILTER_KEYS = ["q"] as const;

/**
 * Screen Tổ chức (TASK 13.1): search by legal name, display name or tax code, Hoạt động / Tạm khóa
 * tabs, the list columns of the task and a 480px quick-look drawer.
 */
export function OrganizationsPage() {
  const tPages = useTranslations("AdminPages");
  const t = useTranslations("AdminOrganizations");
  const tStatus = useTranslations("AdminStatus.organization");
  const searchId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  useFocusShortcut(searchRef, "/");

  const list = useAdminListParams({
    tabs: TABS,
    defaultTab: "ACTIVE",
    sorts: SORTS,
    defaultSort: "legalName",
    defaultDirection: "asc",
    filterKeys: FILTER_KEYS,
  });
  const keyword = list.filters.q ?? "";
  const query = useOrganizations({
    status: list.tab,
    keyword,
    sort: list.sort,
    direction: list.direction,
    page: list.page,
    pageSize: list.pageSize,
  });

  const [preview, setPreview] = useState<OrganizationRowDto | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  const rows = query.data?.items ?? [];
  const meta = query.data?.meta;

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get("q");
    list.setFilter("q", typeof value === "string" ? value : "");
  };

  const tableState: AdminTableState = query.isPending
    ? { status: "loading" }
    : query.isError
      ? { status: "error", message: t("error"), onRetry: () => void query.refetch() }
      : { status: "ready" };

  const columns: AdminColumn<OrganizationRowDto>[] = [
    {
      id: "legalName",
      header: t("columns.legalName"),
      sortKey: "legalName",
      cell: (row) => row.legal_name,
    },
    {
      id: "taxCode",
      header: t("columns.taxCode"),
      cell: (row) => (row.tax_code ? <AdminCode value={row.tax_code} /> : <AdminEmptyValue />),
    },
    {
      id: "representative",
      header: t("columns.representative"),
      isSecondary: true,
      cell: (row) => row.representative.name,
    },
    {
      id: "onSaleEvents",
      header: t("columns.onSaleEvents"),
      sortKey: "onSaleEvents",
      align: "end",
      cell: (row) => <span className="text-admin-number-md">{row.on_sale_event_count}</span>,
    },
    {
      id: "feeRate",
      header: t("columns.feeRate"),
      align: "end",
      cell: (row) => <OrganizationFeeRate basisPoints={row.fee_rate_bp} />,
    },
    {
      id: "unpaidDebt",
      header: t("columns.unpaidDebt"),
      sortKey: "unpaidDebt",
      align: "end",
      cell: (row) => <AdminMoney amount={row.unpaid_debt_amount} />,
    },
    {
      id: "status",
      header: t("columns.status"),
      cell: (row) => <AdminStatusTag tone={ORGANIZATION_TONE[row.status]} label={tStatus(row.status)} />,
    },
  ];

  return (
    <AdminPage>
      <AdminPageHeader
        title={tPages("organizations")}
        description={
          meta
            ? t("summary", { active: meta.counts_by_status.ACTIVE, suspended: meta.counts_by_status.SUSPENDED })
            : undefined
        }
      />

      <form role="search" onSubmit={handleSearch} className="flex flex-col gap-admin-xs">
        <label htmlFor={searchId} className="text-admin-label-md text-admin-ink-muted">
          {t("searchLabel")}
        </label>
        <div className="flex flex-wrap gap-admin-sm">
          <input
            // Remount when the URL changes (back button, clear), so the box shows the active keyword.
            key={keyword}
            ref={searchRef}
            id={searchId}
            name="q"
            type="search"
            defaultValue={keyword}
            placeholder={t("searchPlaceholder")}
            className={cn(
              "w-full min-w-0 rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info md:w-[360px] max-md:text-[16px]",
              ADMIN_CONTROL_HEIGHT_CLASS,
            )}
          />
          <button type="submit" className={adminButtonVariants({ variant: "secondary" })}>
            {t("searchSubmit")}
          </button>
          {list.hasFilters && (
            <button type="button" onClick={list.clearFilters} className={adminButtonVariants({ variant: "ghost" })}>
              {t("clearSearch")}
            </button>
          )}
        </div>
      </form>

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

      <AdminDataTable
        caption={t("caption")}
        columns={columns}
        rows={rows}
        state={tableState}
        getRowKey={(row) => row.id}
        getRowLabel={(row) => row.legal_name}
        getRowHref={(row) => adminOrganizationPath(row.id)}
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
        empty={
          list.hasFilters
            ? {
                message: t("filteredEmpty"),
                action: (
                  <button
                    type="button"
                    onClick={list.clearFilters}
                    className={adminButtonVariants({ variant: "secondary" })}
                  >
                    {t("clearSearch")}
                  </button>
                ),
              }
            : { message: t("empty") }
        }
        phone={{ statusColumnId: "status", fieldColumnIds: ["taxCode", "representative", "unpaidDebt"] }}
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

      <AdminDrawer
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        title={preview?.legal_name ?? tPages("organizations")}
        detailHref={preview ? adminOrganizationPath(preview.id) : ADMIN_ROUTES.organizations}
      >
        {preview && <OrganizationPreview row={preview} />}
      </AdminDrawer>
    </AdminPage>
  );
}
