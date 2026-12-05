"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminCode, AdminEmptyValue, AdminMoney } from "@/components/admin/ui/admin-cells";
import { AdminDataTable, type AdminColumn, type AdminTableState } from "@/components/admin/ui/admin-data-table";
import { AdminDrawer } from "@/components/admin/ui/admin-drawer";
import { AdminFilterTabs } from "@/components/admin/ui/admin-filter-tabs";
import { AdminListSearch } from "@/components/admin/ui/admin-list-search";
import { AdminPagination } from "@/components/admin/ui/admin-pagination";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { ADMIN_ROUTES, adminOrganizationPath } from "@/config/admin-routes";
import { useAdminListParams } from "@/hooks/use-admin-list-params";
import { useOrganizationCounts, useOrganizationFigures, useOrganizations } from "@/hooks/use-admin-organizations";
import { ORGANIZATION_TONE } from "@/lib/admin/status";
import type { OrganizationRowDto, OrganizationSortKey, OrganizationTabStatus } from "@/types/admin";
import { OrganizationFeeRate } from "./organization-fee-rate";
import { OrganizationPreview } from "./organization-preview";

const TABS: readonly OrganizationTabStatus[] = ["ACTIVE", "SUSPENDED"];
// On-sale events and debts belong to other services, so Identity can only sort its own columns.
const SORTS: readonly OrganizationSortKey[] = ["legalName", "createdAt"];
const FILTER_KEYS = ["q"] as const;

/**
 * Screen Tổ chức (TASK 13.1): search by legal name, display name or tax code, Hoạt động / Tạm khóa
 * tabs, the list columns of the task and a 480px quick-look drawer.
 */
export function OrganizationsPage() {
  const tPages = useTranslations("AdminPages");
  const t = useTranslations("AdminOrganizations");
  const tStatus = useTranslations("AdminStatus.organization");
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

  const counts = useOrganizationCounts(keyword).data;

  const [preview, setPreview] = useState<OrganizationRowDto | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  const figures = useOrganizationFigures().data;
  const rows = (query.data?.items ?? []).map((row) => ({
    ...row,
    on_sale_event_count: figures?.onSale ? (figures.onSale.get(row.id) ?? 0) : null,
    unpaid_debt_amount: figures?.unpaid ? (figures.unpaid.get(row.id) ?? 0) : null,
  }));
  const total = query.data?.total ?? 0;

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
      cell: (row) => row.representative?.name ?? <AdminEmptyValue />,
    },
    {
      id: "onSaleEvents",
      header: t("columns.onSaleEvents"),
      align: "end",
      cell: (row) =>
        row.on_sale_event_count === null ? (
          <AdminEmptyValue />
        ) : (
          <span className="text-admin-number-md">{row.on_sale_event_count}</span>
        ),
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
      align: "end",
      cell: (row) => (row.unpaid_debt_amount === null ? <AdminEmptyValue /> : <AdminMoney amount={row.unpaid_debt_amount} />),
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
          counts ? t("summary", { active: counts.ACTIVE, suspended: counts.SUSPENDED }) : undefined
        }
      />

      <AdminListSearch
        label={t("searchLabel")}
        placeholder={t("searchPlaceholder")}
        submitLabel={t("searchSubmit")}
        clearLabel={t("clearSearch")}
        value={keyword}
        onSearch={(value) => list.setFilter("q", value)}
        onClear={list.clearFilters}
      />

      <AdminFilterTabs
        label={t("statusTabsLabel")}
        activeId={list.tab}
        tabs={TABS.map((tab) => ({
          id: tab,
          label: tStatus(tab),
          count: counts?.[tab],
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
        title={preview?.legal_name ?? tPages("organizations")}
        detailHref={preview ? adminOrganizationPath(preview.id) : ADMIN_ROUTES.organizations}
      >
        {preview && <OrganizationPreview row={preview} />}
      </AdminDrawer>
    </AdminPage>
  );
}
