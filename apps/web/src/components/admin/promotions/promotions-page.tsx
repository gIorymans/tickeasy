"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminDataTable, type AdminColumn, type AdminTableState } from "@/components/admin/ui/admin-data-table";
import { AdminFilterTabs } from "@/components/admin/ui/admin-filter-tabs";
import { AdminListSearch } from "@/components/admin/ui/admin-list-search";
import { AdminPagination } from "@/components/admin/ui/admin-pagination";
import { ADMIN_PROMOTION_NEW_PATH, adminPromotionPath } from "@/config/admin-routes";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { useAdminListParams } from "@/hooks/use-admin-list-params";
import { usePromotions } from "@/hooks/use-admin-promotions";
import { Link } from "@/i18n/navigation";
import type { PromotionDto, PromotionSortKey, PromotionStatus } from "@/types/admin";
import { PromotionStatusTag, usePromotionText } from "./promotion-cells";

const TABS: readonly PromotionStatus[] = ["ACTIVE", "PAUSED", "EXHAUSTED", "EXPIRED", "DRAFT"];
const SORTS: readonly PromotionSortKey[] = ["code", "validUntil", "usage"];
const FILTER_KEYS = ["q"] as const;

/** Screen Mã giảm giá sàn (TASK 17.1): five status tabs, the task's columns, search by code. */
export function PromotionsPage() {
  const tPages = useTranslations("AdminPages");
  const t = useTranslations("AdminPromotions");
  const tStatus = useTranslations("AdminStatus.promotion");
  const { formatDateTime } = useAdminFormatters();
  const text = usePromotionText();
  const [nowMs] = useState(() => Date.now());

  const list = useAdminListParams({
    tabs: TABS,
    defaultTab: "ACTIVE",
    sorts: SORTS,
    defaultSort: "validUntil",
    defaultDirection: "asc",
    filterKeys: FILTER_KEYS,
  });
  const keyword = list.filters.q ?? "";
  const query = usePromotions({
    status: list.tab,
    keyword,
    sort: list.sort,
    direction: list.direction,
    page: list.page,
    pageSize: list.pageSize,
  });
  const rows = query.data?.items ?? [];
  const meta = query.data?.meta;

  const tableState: AdminTableState = query.isPending
    ? { status: "loading" }
    : query.isError
      ? { status: "error", message: t("error"), onRetry: () => void query.refetch() }
      : { status: "ready" };

  const columns: AdminColumn<PromotionDto>[] = [
    {
      id: "code",
      header: t("columns.code"),
      sortKey: "code",
      // Codes are 30 characters at most, far shorter than the names other tables lead with.
      widthClass: "w-1/6",
      cell: (row) => <span className="font-admin-mono">{row.code}</span>,
    },
    { id: "type", header: t("columns.type"), isSecondary: true, cell: (row) => text.type(row) },
    { id: "value", header: t("columns.value"), align: "end", cell: (row) => <span className="text-admin-number-md">{text.discount(row)}</span> },
    {
      id: "scope",
      header: t("columns.scope"),
      cell: (row) => (
        <span className="block max-w-[16rem] truncate" title={text.scope(row)}>
          {text.scope(row)}
        </span>
      ),
    },
    {
      id: "usage",
      header: t("columns.usage"),
      sortKey: "usage",
      align: "end",
      cell: (row) => <span className="text-admin-number-md">{t("usage", { used: row.used_count, max: row.max_usage })}</span>,
    },
    {
      id: "validity",
      header: t("columns.validity"),
      sortKey: "validUntil",
      cell: (row) => (
        <span className="flex flex-col">
          <span className="text-admin-number-md">{text.validity(row)}</span>
          {row.status === "ACTIVE" && Date.parse(row.valid_from) > (query.dataUpdatedAt || nowMs) && (
            <span className="text-admin-body-sm text-admin-ink-muted">{t("notStarted", { date: formatDateTime(row.valid_from) })}</span>
          )}
        </span>
      ),
    },
    { id: "status", header: t("columns.status"), cell: (row) => <PromotionStatusTag status={row.status} /> },
  ];

  return (
    <AdminPage>
      <div className="flex flex-wrap items-start justify-between gap-admin-md">
        <AdminPageHeader
          title={tPages("promotions")}
          description={meta ? t("summary", { active: meta.counts_by_status.ACTIVE }) : undefined}
        />
        <Link href={ADMIN_PROMOTION_NEW_PATH} className={adminButtonVariants({ variant: "primary" })}>
          <Plus aria-hidden size={16} strokeWidth={1.75} />
          {t("create")}
        </Link>
      </div>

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
        getRowLabel={(row) => row.code}
        getRowHref={(row) => adminPromotionPath(row.id)}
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
                  <button type="button" onClick={list.clearFilters} className={adminButtonVariants({ variant: "secondary" })}>
                    {t("clearSearch")}
                  </button>
                ),
              }
            : { message: t("empty") }
        }
        phone={{ statusColumnId: "status", fieldColumnIds: ["value", "usage", "validity"] }}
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
    </AdminPage>
  );
}
