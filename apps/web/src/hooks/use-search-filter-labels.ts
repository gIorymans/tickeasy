"use client";

import { useTranslations } from "next-intl";
import { dateKeyToUtcStart } from "@/lib/search/date-range";
import type { Category, City } from "@/types/catalog";
import type { RemovableSearchFilter, SearchFilters } from "@/types/search";
import { useEventFormatters } from "./use-event-formatters";

interface FilterLists {
  cities: readonly City[];
  categories: readonly Category[];
}

/**
 * Human-readable labels for search filters, shared by the filter chips and the
 * active filter list. Unknown city or category codes (e.g. from an old link) fall
 * back to the raw code so the filter can still be seen and removed.
 */
export function useSearchFilterLabels({ cities, categories }: FilterLists) {
  const t = useTranslations("Search");
  const { describeDate, formatPrice } = useEventFormatters();

  const formatDateKey = (dateKey: string) => describeDate(dateKeyToUtcStart(dateKey)).shortDate;

  const priceRangeLabel = (min: number | null, max: number | null): string => {
    if (min !== null && max !== null) {
      return t("priceRange", { min: formatPrice(min), max: formatPrice(max) });
    }
    if (max !== null) return t("priceUpTo", { max: formatPrice(max) });
    return t("priceFromOnly", { min: formatPrice(min ?? 0) });
  };

  const dateLabel = (filters: SearchFilters): string => {
    if (filters.datePreset) return t(`datePreset.${filters.datePreset}`);
    if (filters.dateFrom && filters.dateTo) {
      return t("dateRange", { from: formatDateKey(filters.dateFrom), to: formatDateKey(filters.dateTo) });
    }
    if (filters.dateFrom) return t("dateFromOnly", { from: formatDateKey(filters.dateFrom) });
    return t("dateToOnly", { to: formatDateKey(filters.dateTo ?? "") });
  };

  const activeFilterLabel = (filter: RemovableSearchFilter, filters: SearchFilters): string => {
    switch (filter) {
      case "keyword":
        return t("keywordChip", { keyword: filters.keyword });
      case "city":
        return cities.find((city) => city.code === filters.cityCode)?.name ?? filters.cityCode ?? "";
      case "category":
        return (
          categories.find((category) => category.slug === filters.categorySlug)?.name ??
          filters.categorySlug ??
          ""
        );
      case "date":
        return dateLabel(filters);
      case "price":
        return priceRangeLabel(filters.priceMin, filters.priceMax);
    }
  };

  return { priceRangeLabel, activeFilterLabel };
}
