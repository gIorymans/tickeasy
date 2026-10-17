"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { parseSearchFilters, toSearchQuery } from "@/lib/search/search-filters";
import type { SearchFilters } from "@/types/search";

/**
 * Search filters stored in the query string, so a link can be shared and the
 * back button returns to the same results.
 *
 * Updates use `history.replaceState`, which Next.js syncs with `useSearchParams`
 * without a server round trip: results are fetched on the client, and each filter
 * change replaces the history entry instead of stacking one per keystroke.
 */
export function useSearchFilters() {
  const searchParams = useSearchParams();
  const filters = useMemo(() => parseSearchFilters(searchParams), [searchParams]);

  const replaceFilters = useCallback((next: SearchFilters) => {
    const query = new URLSearchParams(toSearchQuery(next)).toString();
    const { pathname, hash } = window.location;
    // Pass null: Next copies its own history state, and skips syncing `useSearchParams`
    // when given a state object that already carries its internal markers.
    window.history.replaceState(null, "", `${pathname}${query ? `?${query}` : ""}${hash}`);
  }, []);

  /**
   * Merges a change into the filters currently in the address bar. Reading the URL
   * at call time (not the rendered `filters`) keeps two quick changes from
   * overwriting each other before React re-renders.
   */
  const updateFilters = useCallback(
    (change: Partial<SearchFilters> | ((current: SearchFilters) => SearchFilters)) => {
      const current = parseSearchFilters(new URLSearchParams(window.location.search));
      replaceFilters(typeof change === "function" ? change(current) : { ...current, ...change });
    },
    [replaceFilters],
  );

  return { filters, updateFilters };
}
