"use client";

import { useLocale, useTranslations } from "next-intl";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminDateTime, AdminEmptyValue } from "@/components/admin/ui/admin-cells";
import { AdminDataTable, type AdminColumn, type AdminTableState } from "@/components/admin/ui/admin-data-table";
import { AdminFilterTabs } from "@/components/admin/ui/admin-filter-tabs";
import { AdminListSearch } from "@/components/admin/ui/admin-list-search";
import { AdminPagination } from "@/components/admin/ui/admin-pagination";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { EVENT_REVIEW_FROM_PARAM, EVENTS_ON_SALE_SOURCE } from "@/components/admin/event-reviews/event-review-source";
import { ADMIN_ROUTES } from "@/config/admin-routes";
import { useAdminEvents } from "@/hooks/use-admin-events";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { useAdminListParams } from "@/hooks/use-admin-list-params";
import type { AdminStatusTone } from "@/lib/admin/status";
import { localized } from "@/lib/i18n/localized-text";
import { ADMIN_EVENT_SALE_STATES, type AdminEventRow, type AdminEventSaleState } from "@/services/admin-events-service";

/** Catalog sorts by opening or closing sale; the list offers no other order. */
const SORTS = ["sale"] as const;
const FILTER_KEYS = ["q"] as const;

/** The approved event in the review screen, which then leads back here. */
const SALE_STATE_TONE: Record<AdminEventSaleState, AdminStatusTone> = {
  ON_SALE: "success",
  UPCOMING: "info",
  SALE_PAUSED: "warning",
};

const eventPath = (id: string) =>
  `${ADMIN_ROUTES.eventReviews}/${encodeURIComponent(id)}?${EVENT_REVIEW_FROM_PARAM}=${EVENTS_ON_SALE_SOURCE}`;

/**
 * Screen Sự kiện đang bán: approved events in three tabs (on sale, about to open, paused), searched
 * by name or slug. Upcoming events list the sale opening soonest first, the others the sale closing
 * soonest. A row opens the approved event in the event review screen (risk controls, waiting room).
 */
export function EventsOnSalePage() {
  const tPages = useTranslations("AdminPages");
  const t = useTranslations("AdminEventsOnSale");
  const locale = useLocale() === "en" ? "en" : "vi";
  const { formatMoney } = useAdminFormatters();

  const list = useAdminListParams({
    tabs: ADMIN_EVENT_SALE_STATES,
    defaultTab: "ON_SALE",
    sorts: SORTS,
    defaultSort: "sale",
    defaultDirection: "asc",
    filterKeys: FILTER_KEYS,
  });
  const keyword = list.filters.q ?? "";
  const query = useAdminEvents({ saleState: list.tab, keyword, page: list.page, pageSize: list.pageSize });
  const data = query.data;
  const rows = data?.items ?? [];
  const upcoming = list.tab === "UPCOMING";

  const tableState: AdminTableState = query.isPending
    ? { status: "loading" }
    : query.isError
      ? { status: "error", message: t("error"), onRetry: () => void query.refetch() }
      : { status: "ready" };

  const price = (row: AdminEventRow) => {
    if (row.minPrice === null || row.maxPrice === null) return <AdminEmptyValue />;
    const text = row.minPrice === row.maxPrice ? formatMoney(row.minPrice) : `${formatMoney(row.minPrice)} – ${formatMoney(row.maxPrice)}`;
    return <span className="text-admin-number-md whitespace-nowrap">{text}</span>;
  };

  const columns: AdminColumn<AdminEventRow>[] = [
    {
      id: "event",
      header: t("columns.event"),
      cell: (row) => (
        <span className="flex min-w-0 flex-col">
          <span className="block max-w-[40ch] whitespace-normal break-words">{localized(row.name, locale) || row.slug}</span>
          {row.categoryName && <span className="text-admin-body-sm text-admin-ink-muted">{localized(row.categoryName, locale)}</span>}
        </span>
      ),
    },
    {
      id: "organization",
      header: t("columns.organization"),
      cell: (row) =>
        row.organizationName ? (
          <span className="block max-w-[28ch] whitespace-normal break-words">{row.organizationName}</span>
        ) : (
          <AdminEmptyValue />
        ),
    },
    {
      id: "venue",
      header: t("columns.venue"),
      isSecondary: true,
      cell: (row) => {
        const city = localized(row.cityName, locale);
        const venue = localized(row.venueName, locale);
        const text = [venue, city].filter(Boolean).join(", ");
        return text ? <span className="block max-w-[28ch] whitespace-normal break-words">{text}</span> : <AdminEmptyValue />;
      },
    },
    {
      id: "nextSession",
      header: t("columns.nextSession"),
      cell: (row) => (
        <span className="flex flex-col">
          <AdminDateTime value={row.nextSessionStartsAt} />
          <span className="text-admin-body-sm text-admin-ink-muted">{t("upcomingSessions", { count: row.upcomingSessionCount })}</span>
        </span>
      ),
    },
    {
      id: "saleTime",
      header: upcoming ? t("columns.saleStart") : t("columns.saleEnd"),
      align: "end",
      cell: (row) => <AdminDateTime value={upcoming ? row.saleStartAt : row.saleEndAt} />,
    },
    { id: "price", header: t("columns.price"), align: "end", isSecondary: true, cell: price },
    {
      id: "status",
      header: t("columns.status"),
      cell: (row) => (
        <span className="flex flex-col gap-admin-xs">
          <AdminStatusTag tone={SALE_STATE_TONE[row.saleState]} label={t(`states.${row.saleState}`)} />
          {row.pausedAt && row.pauseReason && (
            <span className="block max-w-[28ch] whitespace-normal break-words text-admin-body-sm text-admin-ink-muted">{row.pauseReason}</span>
          )}
        </span>
      ),
    },
  ];

  return (
    <AdminPage>
      <AdminPageHeader
        title={tPages("eventsOnSale")}
        description={
          data
            ? t("summary", {
                onSale: data.countsBySaleState.ON_SALE,
                upcoming: data.countsBySaleState.UPCOMING,
                paused: data.countsBySaleState.SALE_PAUSED,
              })
            : undefined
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
        label={t("tabsLabel")}
        activeId={list.tab}
        tabs={ADMIN_EVENT_SALE_STATES.map((state) => ({
          id: state,
          label: t(`states.${state}`),
          count: data?.countsBySaleState[state],
          href: list.tabHref(state),
        }))}
      />

      <AdminDataTable
        caption={t("caption")}
        columns={columns}
        rows={rows}
        state={tableState}
        getRowKey={(row) => row.id}
        getRowLabel={(row) => localized(row.name, locale) || row.slug}
        getRowHref={(row) => eventPath(row.id)}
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
            : { message: t(`empty.${list.tab}`) }
        }
        phone={{ statusColumnId: "status", fieldColumnIds: ["organization", "nextSession", "saleTime"] }}
        keyboardNavigation
        footer={
          data && data.total > 0 ? (
            <AdminPagination
              page={list.page}
              pageSize={list.pageSize}
              total={data.total}
              onPageChange={list.setPage}
              onPageSizeChange={list.setPageSize}
            />
          ) : null
        }
      />
    </AdminPage>
  );
}
