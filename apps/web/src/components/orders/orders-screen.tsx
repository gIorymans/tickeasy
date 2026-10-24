"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { FilterChip } from "@/components/ui/filter-chip";
import { ORDER_FILTERS, parseOrderQuery } from "@/config/orders";
import { ROUTES } from "@/config/routes";
import { useBuyerOrders } from "@/hooks/use-orders";
import type { OrderFilter } from "@/types/order";
import { OrderError } from "./order-error";
import { OrderListRow } from "./order-list-row";
import { OrdersSkeleton } from "./orders-skeleton";

/** Shareable history filters and pagination. Only one request owns the current page. */
export function OrdersScreen() {
  const t = useTranslations("Orders");
  const params = useSearchParams();
  const { filter, page } = parseOrderQuery(params);
  const query = useBuyerOrders(filter, page);
  const response = query.data;
  const setQuery = (nextFilter: OrderFilter, nextPage: number) => {
    const url = new URL(window.location.href);
    if (nextFilter === "all") url.searchParams.delete("status");
    else url.searchParams.set("status", nextFilter);
    if (nextPage === 1) url.searchParams.delete("page");
    else url.searchParams.set("page", String(nextPage));
    window.history.pushState(null, "", url);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  return (
    <Container className="flex flex-col gap-xl py-xl md:py-2xl">
      <h1 className="text-headline-lg text-ink">{t("heading")}</h1>
      <div
        role="group"
        aria-label={t("filterLabel")}
        className="flex gap-sm overflow-x-auto pb-xs"
      >
        {ORDER_FILTERS.map((value) => (
          <FilterChip
            key={value}
            isSelected={filter === value}
            onClick={() => setQuery(value, 1)}
          >
            {t(`filters.${value}`)}
          </FilterChip>
        ))}
      </div>
      {query.isPending ? (
        <OrdersSkeleton />
      ) : query.isError ? (
        <OrderError error={query.error} retry={() => void query.refetch()} />
      ) : (
        response && (
          <>
            <p role="status" className="text-body-sm text-ink-muted">
              {t("total", { count: response.meta.total })}
            </p>
            {response.data.length === 0 ? (
              <div className="flex flex-col items-start gap-lg bg-surface p-xl">
                <h2 className="text-headline-sm text-ink">
                  {t(filter === "all" ? "empty" : "emptyFiltered")}
                </h2>
                <p className="text-body-md text-ink-muted">{t("emptyBody")}</p>
                {filter !== "all" && (
                  <Button variant="tertiary" onClick={() => setQuery("all", 1)}>
                    {t("clearFilter")}
                  </Button>
                )}
                <ButtonLink href={ROUTES.search}>{t("findEvents")}</ButtonLink>
              </div>
            ) : (
              <ul aria-label={t("listLabel")} className="bg-surface">
                {response.data.map((order) => (
                  <OrderListRow key={order.id} order={order} />
                ))}
              </ul>
            )}
            {(page > 1 || response.meta.has_next) && (
              <nav
                aria-label={t("pagination")}
                className="flex flex-wrap items-center justify-between gap-md"
              >
                <Button
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setQuery(filter, page - 1)}
                >
                  {t("previous")}
                </Button>
                <p className="text-body-sm text-ink-muted">
                  {t("page", {
                    page,
                    total: Math.max(
                      page,
                      Math.ceil(response.meta.total / response.meta.page_size),
                    ),
                  })}
                </p>
                <Button
                  variant="secondary"
                  disabled={!response.meta.has_next}
                  onClick={() => setQuery(filter, page + 1)}
                >
                  {t("next")}
                </Button>
              </nav>
            )}
          </>
        )
      )}
    </Container>
  );
}
