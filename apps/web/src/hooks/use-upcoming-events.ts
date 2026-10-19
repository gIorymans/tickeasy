"use client";

import { useInfiniteQuery, type InfiniteData } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { fetchUpcomingEvents, type EventSummaryPage } from "@/services/catalog-service";
import { QUERY_KEYS } from "./query-keys";

const FIRST_PAGE = 1;

/** Server-rendered first page is reused without refetching for this long. */
const UPCOMING_STALE_MS = 60_000;

interface UseUpcomingEventsOptions {
  cityCode: string | null;
  /** First page rendered on the server, only valid for `initialCityCode`. */
  initialPage: EventSummaryPage | null;
  initialCityCode: string | null;
}

/** Upcoming events for a city, loaded page by page ("Show more"). */
export function useUpcomingEvents({ cityCode, initialPage, initialCityCode }: UseUpcomingEventsOptions) {
  const locale = useLocale();
  const initialData: InfiniteData<EventSummaryPage, number> | undefined =
    initialPage && cityCode === initialCityCode
      ? { pages: [initialPage], pageParams: [FIRST_PAGE] }
      : undefined;

  return useInfiniteQuery({
    queryKey: QUERY_KEYS.upcomingEvents(locale, cityCode),
    queryFn: ({ pageParam }) => fetchUpcomingEvents({ locale, cityCode, page: pageParam }),
    initialPageParam: FIRST_PAGE,
    getNextPageParam: (lastPage) => (lastPage.meta.has_next ? lastPage.meta.page + 1 : undefined),
    initialData,
    staleTime: UPCOMING_STALE_MS,
  });
}
