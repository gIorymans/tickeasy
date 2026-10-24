"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminDateTime } from "@/components/admin/ui/admin-cells";
import { AdminDataTable, type AdminColumn, type AdminTableState } from "@/components/admin/ui/admin-data-table";
import { AdminDrawer } from "@/components/admin/ui/admin-drawer";
import { AdminFilterTabs } from "@/components/admin/ui/admin-filter-tabs";
import { AdminListSearch } from "@/components/admin/ui/admin-list-search";
import { AdminPagination } from "@/components/admin/ui/admin-pagination";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { ADMIN_ROUTES, adminUserPath } from "@/config/admin-routes";
import { useAdminListParams } from "@/hooks/use-admin-list-params";
import { useUsers } from "@/hooks/use-admin-users";
import { ACCOUNT_TONE } from "@/lib/admin/status";
import type { AccountStatus } from "@/types/account";
import type { UserRowDto, UserSortKey } from "@/types/admin";
import { UserName, userName, UserOrganization, UserSignInMethods } from "./user-cells";
import { UserPreview } from "./user-preview";

const TABS: readonly AccountStatus[] = ["ACTIVE", "INACTIVE"];
const SORTS: readonly UserSortKey[] = ["name", "createdAt"];
const FILTER_KEYS = ["q"] as const;

/**
 * Screen Người dùng (TASK 14.1): search by email or name, Hoạt động / Đã khóa tabs, the list
 * columns of the task and a 480px quick-look drawer. Newest accounts first.
 */
export function UsersPage() {
  const tPages = useTranslations("AdminPages");
  const t = useTranslations("AdminUsers");
  const tStatus = useTranslations("AdminStatus.account");

  const list = useAdminListParams({
    tabs: TABS,
    defaultTab: "ACTIVE",
    sorts: SORTS,
    defaultSort: "createdAt",
    defaultDirection: "desc",
    filterKeys: FILTER_KEYS,
  });
  const keyword = list.filters.q ?? "";
  const query = useUsers({
    status: list.tab,
    keyword,
    sort: list.sort,
    direction: list.direction,
    page: list.page,
    pageSize: list.pageSize,
  });

  const [preview, setPreview] = useState<UserRowDto | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const rows = query.data?.items ?? [];
  const meta = query.data?.meta;

  const tableState: AdminTableState = query.isPending
    ? { status: "loading" }
    : query.isError
      ? { status: "error", message: t("error"), onRetry: () => void query.refetch() }
      : { status: "ready" };

  const columns: AdminColumn<UserRowDto>[] = [
    { id: "name", header: t("columns.name"), sortKey: "name", cell: (row) => <UserName user={row} /> },
    { id: "email", header: t("columns.email"), cell: (row) => row.email },
    {
      id: "signIn",
      header: t("columns.signIn"),
      isSecondary: true,
      cell: (row) => <UserSignInMethods user={row} />,
    },
    { id: "organization", header: t("columns.organization"), cell: (row) => <UserOrganization user={row} /> },
    {
      id: "createdAt",
      header: t("columns.createdAt"),
      sortKey: "createdAt",
      align: "end",
      cell: (row) => <AdminDateTime value={row.created_at} />,
    },
    {
      id: "status",
      header: t("columns.status"),
      cell: (row) => <AdminStatusTag tone={ACCOUNT_TONE[row.status]} label={tStatus(row.status)} />,
    },
  ];

  return (
    <AdminPage>
      <AdminPageHeader
        title={tPages("users")}
        description={
          meta ? t("summary", { active: meta.counts_by_status.ACTIVE, locked: meta.counts_by_status.INACTIVE }) : undefined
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
        getRowLabel={(row) => userName(row) ?? row.email}
        getRowHref={(row) => adminUserPath(row.id)}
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
        phone={{ statusColumnId: "status", fieldColumnIds: ["email", "organization", "createdAt"] }}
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
        title={preview ? (userName(preview) ?? preview.email) : tPages("users")}
        detailHref={preview ? adminUserPath(preview.id) : ADMIN_ROUTES.users}
      >
        {preview && <UserPreview row={preview} />}
      </AdminDrawer>
    </AdminPage>
  );
}
