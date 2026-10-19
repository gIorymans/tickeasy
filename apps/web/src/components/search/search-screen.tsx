"use client";

import { SlidersHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FilterChip } from "@/components/ui/filter-chip";
import { useSearchEvents } from "@/hooks/use-search-events";
import { useSearchFilters } from "@/hooks/use-search-filters";
import {
  listActiveFilters,
  SEARCH_DATE_PRESETS,
  withoutAllFilters,
  withoutFilter,
} from "@/lib/search/search-filters";
import type { EventSummaryPage } from "@/services/catalog-service";
import type { Category, City } from "@/types/catalog";
import { ActiveFilterChips } from "./active-filter-chips";
import { SearchFilterPanel } from "./search-filter-panel";
import { SearchFiltersSheet } from "./search-filters-sheet";
import { SearchKeywordField } from "./search-keyword-field";
import { SearchResults } from "./search-results";

interface SearchScreenProps {
  cities: City[];
  categories: Category[];
  hasCitiesError: boolean;
  hasCategoriesError: boolean;
  initialPage: EventSummaryPage | null;
  initialFiltersKey: string;
}

/**
 * Search (FR20). Phones and tablets: keyword and quick date chips above the results,
 * every other filter in a bottom sheet. Desktop (from 1024px, where a 3/12 column is wide
 * enough for the filters): filter column 3/12 on the left, results 9/12.
 */
export function SearchScreen({
  cities,
  categories,
  hasCitiesError,
  hasCategoriesError,
  initialPage,
  initialFiltersKey,
}: SearchScreenProps) {
  const t = useTranslations("Search");
  const { filters, updateFilters } = useSearchFilters();
  const query = useSearchEvents({ filters, initialPage, initialFiltersKey });
  const [isSheetOpen, setSheetOpen] = useState(false);

  const activeFilters = listActiveFilters(filters);
  const sheetFilterCount = activeFilters.filter((filter) => filter !== "keyword").length;
  const total = query.data?.pages.at(-1)?.meta.total ?? null;
  const clearAll = () => updateFilters(withoutAllFilters);

  const panelProps = {
    filters,
    onChange: updateFilters,
    cities,
    categories,
    hasCitiesError,
    hasCategoriesError,
  };

  return (
    <div className="grid gap-xl lg:grid-cols-12 lg:gap-gutter-desktop">
      <div className="flex min-w-0 flex-col gap-sm lg:col-span-3 lg:gap-xl">
        <SearchKeywordField
          value={filters.keyword}
          onCommit={(keyword) => updateFilters({ keyword })}
        />

        <div className="-mx-margin-mobile flex gap-x-sm overflow-x-auto px-margin-mobile scrollbar-none md:-mx-margin-desktop md:px-margin-desktop lg:hidden">
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={isSheetOpen}
            className="group inline-flex min-h-tap-min shrink-0 items-center"
          >
            <span className="inline-flex h-[36px] items-center gap-xs rounded-sm border border-ink bg-surface px-md text-label-md whitespace-nowrap text-ink">
              <SlidersHorizontal aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
              {sheetFilterCount > 0
                ? t("openFiltersCount", { count: sheetFilterCount })
                : t("openFilters")}
            </span>
          </button>
          {SEARCH_DATE_PRESETS.map((preset) => {
            const isSelected = filters.datePreset === preset;
            return (
              <FilterChip
                key={preset}
                isSelected={isSelected}
                onClick={() =>
                  updateFilters({ datePreset: isSelected ? null : preset, dateFrom: null, dateTo: null })
                }
              >
                {t(`datePreset.${preset}`)}
              </FilterChip>
            );
          })}
        </div>

        <section aria-labelledby="search-filters" className="hidden flex-col gap-lg lg:flex">
          <h2 id="search-filters" className="text-headline-sm text-ink">
            {t("filtersHeading")}
          </h2>
          <SearchFilterPanel {...panelProps} chipLayout="wrap" />
        </section>
      </div>

      <div className="min-w-0 lg:col-span-9">
        <SearchResults
          query={query}
          sort={filters.sort}
          onSortChange={(sort) => updateFilters({ sort })}
          hasFilters={activeFilters.length > 0}
          onClearFilters={clearAll}
          activeFilters={
            <ActiveFilterChips
              filters={filters}
              activeFilters={activeFilters}
              cities={cities}
              categories={categories}
              onRemove={(filter) => updateFilters((current) => withoutFilter(current, filter))}
              onClearAll={clearAll}
            />
          }
        />
      </div>

      <SearchFiltersSheet
        {...panelProps}
        isOpen={isSheetOpen}
        onOpenChange={setSheetOpen}
        resultCount={total}
        isCounting={query.isPending || query.isPlaceholderData}
      />
    </div>
  );
}
