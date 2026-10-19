"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { ADMIN_SEARCH_DEBOUNCE_MS, ADMIN_SEARCH_MIN_LENGTH } from "@/config/admin";
import { routing, type AppLocale } from "@/i18n/routing";
import { isApiError } from "@/lib/api/api-error";
import { searchAdmin } from "@/services/admin-service";
import type { AdminSearchGroup } from "@/types/admin";
import { useDebouncedValue } from "./use-debounce";
import { QUERY_KEYS } from "./query-keys";

const NO_GROUPS: AdminSearchGroup[] = [];

export type AdminSearchState =
  | { status: "tooShort" }
  | { status: "loading" }
  | { status: "error" }
  | { status: "done"; groups: AdminSearchGroup[] };

/**
 * Global admin search for the text being typed. The request starts after a pause in typing;
 * when a newer term replaces it, the outdated query loses its observer and React Query aborts
 * its request through the `signal`.
 * @param draft raw text in the search field
 * @returns the state and the term the shown results belong to (for highlighting)
 */
export function useAdminSearch(draft: string): { state: AdminSearchState; term: string } {
  const locale = useLocale();
  const appLocale: AppLocale = routing.locales.find((item) => item === locale) ?? routing.defaultLocale;
  const term = useDebouncedValue(draft.trim().replace(/\s+/g, " "), ADMIN_SEARCH_DEBOUNCE_MS);
  const isEnabled = term.length >= ADMIN_SEARCH_MIN_LENGTH;

  const query = useQuery({
    queryKey: QUERY_KEYS.adminSearch(appLocale, term),
    queryFn: ({ signal }) => searchAdmin({ term, locale: appLocale, signal }),
    enabled: isEnabled,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    // A 4xx answer will not change by asking again; a typed retry is one keystroke away.
    retry: (failureCount, error) => !(isApiError(error) && error.status < 500) && failureCount < 1,
  });

  if (draft.trim().length < ADMIN_SEARCH_MIN_LENGTH) return { state: { status: "tooShort" }, term };
  if (!isEnabled || query.isPending) return { state: { status: "loading" }, term };
  if (query.isError) return { state: { status: "error" }, term };
  // Previous results stay visible while the next ones arrive, so the popover does not flicker.
  return { state: { status: "done", groups: query.data ?? NO_GROUPS }, term };
}
