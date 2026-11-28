"use client";

import { useLocale, useTranslations } from "next-intl";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import { AdminDateTime } from "@/components/admin/ui/admin-cells";
import { AdminDataTable, type AdminColumn, type AdminTableState } from "@/components/admin/ui/admin-data-table";
import { AdminFilterTabs } from "@/components/admin/ui/admin-filter-tabs";
import { AdminPagination } from "@/components/admin/ui/admin-pagination";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { adminRefundRequestPath } from "@/config/admin-routes";
import { useAdminListParams } from "@/hooks/use-admin-list-params";
import { useAdminRefundRequests } from "@/hooks/use-admin-refund-requests";
import type { RefundRequestDto } from "@/types/refund-requests";
import { REFUND_REQUEST_TABS, REFUND_REQUEST_TONE, refundEventName } from "./refund-request-labels";

const SORTS = ["submittedAt"] as const;

/**
 * Admin queue of organizer refund requests (Catalog `GET /api/v1/admin/refund-requests`), one
 * status per tab, oldest first so the longest waiting request is decided first.
 */
export function RefundRequestsPage() {
  const tPages = useTranslations("AdminPages");
  const t = useTranslations("AdminRefundRequests");
  const locale = useLocale();
  const list = useAdminListParams({
    tabs: REFUND_REQUEST_TABS,
    defaultTab: "PENDING_APPROVAL",
    sorts: SORTS,
    defaultSort: "submittedAt",
    defaultDirection: "asc",
    filterKeys: [],
  });
  const query = useAdminRefundRequests({ status: list.tab, page: list.page, pageSize: list.pageSize });
  const rows = query.data?.content ?? [];
  const total = query.data?.totalElements ?? 0;

  const tableState: AdminTableState = query.isPending
    ? { status: "loading" }
    : query.isError
      ? { status: "error", message: t("errorMessage"), onRetry: () => void query.refetch() }
      : { status: "ready" };

  const eventName = (row: RefundRequestDto) => refundEventName(row, locale) ?? t("unknownEvent");
  const columns: AdminColumn<RefundRequestDto>[] = [
    { id: "event", header: t("columns.event"), cell: (row) => <span className="block truncate font-medium">{eventName(row)}</span> },
    {
      id: "organization",
      header: t("columns.organization"),
      isSecondary: true,
      cell: (row) => row.organizationName ?? <span className="text-admin-ink-muted">{t("unknownOrganization")}</span>,
    },
    { id: "reasonType", header: t("columns.reasonType"), cell: (row) => t(`reasonType.${row.reasonType}`) },
    {
      id: "scope",
      header: t("columns.scope"),
      cell: (row) => (row.scope === "EVENT" ? t("scope.EVENT") : t("scope.SESSIONS", { count: row.sessions.length })),
    },
    {
      id: "submittedAt",
      header: t("columns.submittedAt"),
      align: "end",
      cell: (row) => <AdminDateTime value={row.submittedAt} />,
    },
    {
      id: "status",
      header: t("columns.status"),
      cell: (row) => <AdminStatusTag tone={REFUND_REQUEST_TONE[row.status]} label={t(`status.${row.status}`)} />,
    },
  ];

  return (
    <AdminPage>
      <AdminPageHeader title={tPages("refundRequests")} description={t("summary")} />
      <AdminFilterTabs
        label={t("statusTabsLabel")}
        activeId={list.tab}
        tabs={REFUND_REQUEST_TABS.map((tab) => ({
          id: tab,
          label: t(`status.${tab}`),
          count: tab === list.tab ? query.data?.totalElements : undefined,
          href: list.tabHref(tab),
        }))}
      />
      <AdminDataTable
        caption={tPages("refundRequests")}
        columns={columns}
        rows={rows}
        state={tableState}
        getRowKey={(row) => row.refundRequestId}
        getRowLabel={eventName}
        getRowHref={(row) => adminRefundRequestPath(row.refundRequestId)}
        empty={{ message: t("emptyMessage") }}
        phone={{ statusColumnId: "status", fieldColumnIds: ["organization", "scope", "submittedAt"] }}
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
    </AdminPage>
  );
}
