"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { ADMIN_DEFAULT_PAGE_SIZE, ADMIN_LIST_PARAMS, ADMIN_PAGE_SIZES } from "@/config/admin-ui";
import { usePathname, useRouter } from "@/i18n/navigation";

export type SortDirection = "asc" | "desc";

interface ListParamsConfig<TTab extends string, TSort extends string> {
  tabs: readonly TTab[];
  defaultTab: TTab;
  sorts: readonly TSort[];
  defaultSort: TSort;
  defaultDirection: SortDirection;
  /** Query keys of the list filters, e.g. `q` and `type`. */
  filterKeys: readonly string[];
}

function pick<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return allowed.find((item) => item === value) ?? fallback;
}

/**
 * Tab, filters, sort and page of an admin list, kept in the query string so a link shares the
 * exact view (ADMIN_TASKS.md TASK 02.2). Default values are left out of the URL; changing the
 * tab, a filter, the sort or the page size goes back to page 1.
 */
export function useAdminListParams<TTab extends string, TSort extends string>(
  config: ListParamsConfig<TTab, TSort>,
) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { tabs, defaultTab, sorts, defaultSort, defaultDirection, filterKeys } = config;

  const tab = pick(searchParams.get(ADMIN_LIST_PARAMS.tab), tabs, defaultTab);
  const sort = pick(searchParams.get(ADMIN_LIST_PARAMS.sort), sorts, defaultSort);
  const direction = pick<SortDirection>(searchParams.get(ADMIN_LIST_PARAMS.direction), ["asc", "desc"], defaultDirection);
  const page = Math.max(1, Number.parseInt(searchParams.get(ADMIN_LIST_PARAMS.page) ?? "1", 10) || 1);
  const sizeParam = Number(searchParams.get(ADMIN_LIST_PARAMS.pageSize));
  const pageSize = ADMIN_PAGE_SIZES.find((size) => size === sizeParam) ?? ADMIN_DEFAULT_PAGE_SIZE;
  const filters: Record<string, string> = Object.fromEntries(
    filterKeys.map((key) => [key, searchParams.get(key) ?? ""]),
  );
  const hasFilters = filterKeys.some((key) => Boolean(searchParams.get(key)));

  const update = useCallback(
    (changes: Record<string, string | null>, resetPage: boolean) => {
      const next = new URLSearchParams(searchParams.toString());
      Object.entries(changes).forEach(([key, value]) => {
        if (value === null || value === "") next.delete(key);
        else next.set(key, value);
      });
      if (resetPage) next.delete(ADMIN_LIST_PARAMS.page);
      const query = next.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  return {
    tab,
    sort,
    direction,
    page,
    pageSize,
    filters,
    hasFilters,
    /** Href of a tab, for links that keep the filters. */
    tabHref: (nextTab: TTab) => {
      const next = new URLSearchParams(searchParams.toString());
      if (nextTab === defaultTab) next.delete(ADMIN_LIST_PARAMS.tab);
      else next.set(ADMIN_LIST_PARAMS.tab, nextTab);
      next.delete(ADMIN_LIST_PARAMS.page);
      const query = next.toString();
      return query ? `${pathname}?${query}` : pathname;
    },
    /** Pressing the sorted column flips the direction; another column starts ascending. */
    toggleSort: (column: TSort) => {
      const nextDirection: SortDirection = column === sort && direction === "asc" ? "desc" : "asc";
      const isDefault = column === defaultSort && nextDirection === defaultDirection;
      update(
        {
          [ADMIN_LIST_PARAMS.sort]: isDefault ? null : column,
          [ADMIN_LIST_PARAMS.direction]: isDefault ? null : nextDirection,
        },
        true,
      );
    },
    setPage: (nextPage: number) =>
      update({ [ADMIN_LIST_PARAMS.page]: nextPage <= 1 ? null : String(nextPage) }, false),
    setPageSize: (size: number) =>
      update({ [ADMIN_LIST_PARAMS.pageSize]: size === ADMIN_DEFAULT_PAGE_SIZE ? null : String(size) }, true),
    setFilter: (key: string, value: string) => update({ [key]: value.trim() || null }, true),
    clearFilters: () => update(Object.fromEntries(filterKeys.map((key) => [key, null])), true),
  };
}
