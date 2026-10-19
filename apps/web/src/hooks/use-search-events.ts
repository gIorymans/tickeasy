"use client";

import { keepPreviousData, useInfiniteQuery, type InfiniteData } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { SEARCH_STALE_MS } from "@/config/search";
import { searchFiltersKey } from "@/lib/search/search-filters";
import { fetchSearchEvents, type EventSummaryPage } from "@/services/catalog-service";
import type { SearchFilters } from "@/types/search";
import { QUERY_KEYS } from "./query-keys";

const FIRST_PAGE = 1;

interface UseSearchEventsOptions {
  filters: SearchFilters;
  /** First page rendered on the server, only valid for `initialFiltersKey`. */
  initialPage: EventSummaryPage | null;
  initialFiltersKey: string;
}

/**
 * Search results for the current filters, loaded page by page ("Show more").
 * React Query passes an `AbortSignal` to each request and aborts it when the filters
 * change before it finishes, so a slow older search never overwrites a newer one.
 * The previous results stay on screen while the new ones load.
 */
export function useSearchEvents({ filters, initialPage, initialFiltersKey }: UseSearchEventsOptions) {
  const locale = useLocale();
  const filtersKey = searchFiltersKey(filters);
  const initialData: InfiniteData<EventSummaryPage, number> | undefined =
    initialPage && filtersKey === initialFiltersKey
      ? { pages: [initialPage], pageParams: [FIRST_PAGE] }
      : undefined;

  return useInfiniteQuery({
    queryKey: QUERY_KEYS.searchEvents(locale, filtersKey),
    queryFn: ({ pageParam, signal }) =>
      fetchSearchEvents({ locale, filters, page: pageParam, signal }),
    initialPageParam: FIRST_PAGE,
    getNextPageParam: (lastPage) => (lastPage.meta.has_next ? lastPage.meta.page + 1 : undefined),
    initialData,
    placeholderData: keepPreviousData,
    staleTime: SEARCH_STALE_MS,
  });
}
