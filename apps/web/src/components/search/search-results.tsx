"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { EventListFooter } from "@/components/events/event-list-footer";
import { EventRowsSkeleton } from "@/components/events/event-rows-skeleton";
import { EventScheduleList } from "@/components/events/event-schedule-list";
import { InlineError } from "@/components/feedback/inline-error";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/select-field";
import type { useSearchEvents } from "@/hooks/use-search-events";
import { SEARCH_SORTS } from "@/lib/search/search-filters";
import type { SearchSort } from "@/types/search";

interface SearchResultsProps {
  query: ReturnType<typeof useSearchEvents>;
  sort: SearchSort;
  onSortChange: (sort: SearchSort) => void;
  hasFilters: boolean;
  onClearFilters: () => void;
  /** Active filter list, shown next to the result count. */
  activeFilters: ReactNode;
}

/** Result count, sort, active filters and the schedule-style result rows with "Show more". */
export function SearchResults({
  query,
  sort,
  onSortChange,
  hasFilters,
  onClearFilters,
  activeFilters,
}: SearchResultsProps) {
  const t = useTranslations("Search");
  const events = query.data?.pages.flatMap((page) => page.items) ?? [];
  const total = query.data?.pages.at(-1)?.meta.total ?? 0;
  const isUpdating = query.isPlaceholderData;
  const sortOptions = SEARCH_SORTS.map((id) => ({ id, label: t(`sort.${id}`) }));

  return (
    <section aria-labelledby="search-results" className="flex min-w-0 flex-col gap-lg">
      <h2 id="search-results" className="sr-only">
        {t("resultsHeading")}
      </h2>

      {/*
        Phones and tablets: count, active filter row, then sort, stacked.
        Desktop: count and active filters share one wrapping line on the left, sort sits on
        the right; the first line is as tall as the select so both line up.
      */}
      <div className="flex flex-col gap-md lg:flex-row lg:items-start lg:justify-between lg:gap-xl">
        <div className="flex min-w-0 flex-col gap-sm lg:flex-1 lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-md lg:gap-y-0">
          <p aria-live="polite" className="text-label-lg text-ink lg:flex lg:min-h-3xl lg:items-center">
            {query.isPending
              ? t("loading")
              : isUpdating
                ? t("updating")
                : t("resultCount", { count: total })}
          </p>
          {activeFilters}
        </div>
        <SelectField
          label={t("sortLabel")}
          labelPlacement="inline-lg"
          options={sortOptions}
          value={sort}
          onChange={(id) => onSortChange(id === "price_asc" ? "price_asc" : "date")}
          className="lg:w-[280px] lg:shrink-0"
        />
      </div>

      {query.isPending && <EventRowsSkeleton label={t("loading")} />}

      {query.isError && !query.data && (
        <InlineError
          message={t("error")}
          action={
            <Button variant="secondary" disabled={query.isFetching} onClick={() => query.refetch()}>
              {query.isFetching ? t("retrying") : t("retry")}
            </Button>
          }
        />
      )}

      {query.isSuccess && events.length === 0 && (
        <div className="flex flex-col items-start gap-md bg-surface p-lg">
          <p className="text-body-md text-ink">{hasFilters ? t("emptyFiltered") : t("emptyAll")}</p>
          {hasFilters && (
            <Button variant="secondary" onClick={onClearFilters}>
              {t("clearFilters")}
            </Button>
          )}
        </div>
      )}

      {events.length > 0 && (
        <div aria-busy={isUpdating} className="flex flex-col gap-lg">
          <EventScheduleList events={events} groupByDay={sort === "date"} isFirstRowAboveFold />
          <EventListFooter
            shown={events.length}
            total={total}
            hasNextPage={query.hasNextPage}
            isFetchingNextPage={query.isFetchingNextPage}
            isFetchNextPageError={query.isFetchNextPageError}
            onLoadMore={() => query.fetchNextPage()}
          />
        </div>
      )}
    </section>
  );
}
