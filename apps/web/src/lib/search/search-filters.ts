import {
  SEARCH_CATEGORY_PARAM,
  SEARCH_CITY_PARAM,
  SEARCH_DATE_PARAM,
  SEARCH_FROM_PARAM,
  SEARCH_KEYWORD_PARAM,
  SEARCH_PRICE_MAX_PARAM,
  SEARCH_PRICE_MIN_PARAM,
  SEARCH_SORT_PARAM,
  SEARCH_TO_PARAM,
} from "@/config/routes";
import { KEYWORD_MAX_LENGTH } from "@/config/search";
import type {
  RemovableSearchFilter,
  SearchDatePreset,
  SearchFilters,
  SearchSort,
} from "@/types/search";
import { isDateKey } from "./date-range";

export const DEFAULT_SEARCH_SORT: SearchSort = "date";

export const SEARCH_DATE_PRESETS: readonly SearchDatePreset[] = ["today", "weekend", "month"];
export const SEARCH_SORTS: readonly SearchSort[] = ["date", "price_asc"];

export const EMPTY_SEARCH_FILTERS: SearchFilters = {
  keyword: "",
  cityCode: null,
  categorySlug: null,
  datePreset: null,
  dateFrom: null,
  dateTo: null,
  priceMin: null,
  priceMax: null,
  sort: DEFAULT_SEARCH_SORT,
};

const PRICE_PATTERN = /^\d{1,10}$/;

/** Minimal read interface shared by `URLSearchParams` and Next's readonly variant. */
interface QueryReader {
  get(name: string): string | null;
}

/**
 * Cleans a typed keyword the same way for the URL and the gateway.
 * @param raw text from the keyword field
 */
export function normalizeKeyword(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").slice(0, KEYWORD_MAX_LENGTH);
}

function readText(params: QueryReader, name: string): string | null {
  const value = params.get(name)?.trim();
  return value ? value : null;
}

function readOneOf<T extends string>(
  params: QueryReader,
  name: string,
  allowed: readonly T[],
): T | null {
  const value = params.get(name);
  return allowed.find((item) => item === value) ?? null;
}

function readPrice(params: QueryReader, name: string): number | null {
  const value = params.get(name);
  return value && PRICE_PATTERN.test(value) ? Number(value) : null;
}

function readDate(params: QueryReader, name: string): string | null {
  const value = params.get(name);
  return value && isDateKey(value) ? value : null;
}

/** Puts a reversed pair back in order so a hand-edited URL still means a range. */
function ordered<T extends string | number>(low: T | null, high: T | null): [T | null, T | null] {
  return low !== null && high !== null && low > high ? [high, low] : [low, high];
}

/**
 * Reads the search filters from a query string. Invalid values are ignored rather
 * than rejected, so a shared or hand-edited link always opens a usable page.
 * City and category codes are not checked against the lists: an unknown code simply
 * returns no results, and the active filter list still lets the buyer remove it.
 * @param params current query string
 */
export function parseSearchFilters(params: QueryReader): SearchFilters {
  const datePreset = readOneOf(params, SEARCH_DATE_PARAM, SEARCH_DATE_PRESETS);
  const [dateFrom, dateTo] = datePreset
    ? [null, null]
    : ordered(readDate(params, SEARCH_FROM_PARAM), readDate(params, SEARCH_TO_PARAM));
  const [priceMin, priceMax] = ordered(
    readPrice(params, SEARCH_PRICE_MIN_PARAM),
    readPrice(params, SEARCH_PRICE_MAX_PARAM),
  );

  return {
    keyword: normalizeKeyword(params.get(SEARCH_KEYWORD_PARAM) ?? ""),
    cityCode: readText(params, SEARCH_CITY_PARAM),
    categorySlug: readText(params, SEARCH_CATEGORY_PARAM),
    datePreset,
    dateFrom,
    dateTo,
    priceMin,
    priceMax,
    sort: readOneOf(params, SEARCH_SORT_PARAM, SEARCH_SORTS) ?? DEFAULT_SEARCH_SORT,
  };
}

/**
 * Turns the `searchParams` prop of a page into a reader, keeping the first value
 * of repeated parameters like the browser's `URLSearchParams.get` does.
 */
export function toQueryReader(
  record: Record<string, string | string[] | undefined>,
): URLSearchParams {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(record)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) params.set(name, first);
  }
  return params;
}

/**
 * Writes the filters as query string entries in a fixed order, omitting defaults,
 * so equal filters always produce the same URL.
 */
export function toSearchQuery(filters: SearchFilters): Record<string, string> {
  const query: Record<string, string> = {};
  if (filters.keyword) query[SEARCH_KEYWORD_PARAM] = filters.keyword;
  if (filters.cityCode) query[SEARCH_CITY_PARAM] = filters.cityCode;
  if (filters.categorySlug) query[SEARCH_CATEGORY_PARAM] = filters.categorySlug;
  if (filters.datePreset) {
    query[SEARCH_DATE_PARAM] = filters.datePreset;
  } else {
    if (filters.dateFrom) query[SEARCH_FROM_PARAM] = filters.dateFrom;
    if (filters.dateTo) query[SEARCH_TO_PARAM] = filters.dateTo;
  }
  if (filters.priceMin !== null) query[SEARCH_PRICE_MIN_PARAM] = String(filters.priceMin);
  if (filters.priceMax !== null) query[SEARCH_PRICE_MAX_PARAM] = String(filters.priceMax);
  if (filters.sort !== DEFAULT_SEARCH_SORT) query[SEARCH_SORT_PARAM] = filters.sort;
  return query;
}

/** Stable string identity of the filters, used in query keys. */
export function searchFiltersKey(filters: SearchFilters): string {
  return new URLSearchParams(toSearchQuery(filters)).toString();
}

export function hasDateFilter(filters: SearchFilters): boolean {
  return filters.datePreset !== null || filters.dateFrom !== null || filters.dateTo !== null;
}

export function hasPriceFilter(filters: SearchFilters): boolean {
  return filters.priceMin !== null || filters.priceMax !== null;
}

/** Filters that are switched on, in the order they are listed to the buyer. Sort is not a filter. */
export function listActiveFilters(filters: SearchFilters): RemovableSearchFilter[] {
  const active: RemovableSearchFilter[] = [];
  if (filters.keyword) active.push("keyword");
  if (filters.cityCode) active.push("city");
  if (hasDateFilter(filters)) active.push("date");
  if (filters.categorySlug) active.push("category");
  if (hasPriceFilter(filters)) active.push("price");
  return active;
}

/**
 * Returns the filters with one filter switched off.
 * @param filters current filters
 * @param filter the filter to remove
 */
export function withoutFilter(filters: SearchFilters, filter: RemovableSearchFilter): SearchFilters {
  switch (filter) {
    case "keyword":
      return { ...filters, keyword: "" };
    case "city":
      return { ...filters, cityCode: null };
    case "category":
      return { ...filters, categorySlug: null };
    case "date":
      return { ...filters, datePreset: null, dateFrom: null, dateTo: null };
    case "price":
      return { ...filters, priceMin: null, priceMax: null };
  }
}

/** Returns the filters with every filter switched off; the chosen sort is kept. */
export function withoutAllFilters(filters: SearchFilters): SearchFilters {
  return { ...EMPTY_SEARCH_FILTERS, sort: filters.sort };
}
