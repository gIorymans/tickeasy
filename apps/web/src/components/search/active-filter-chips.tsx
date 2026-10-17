"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useSearchFilterLabels } from "@/hooks/use-search-filter-labels";
import type { Category, City } from "@/types/catalog";
import type { RemovableSearchFilter, SearchFilters } from "@/types/search";

interface ActiveFilterChipsProps {
  filters: SearchFilters;
  activeFilters: RemovableSearchFilter[];
  cities: City[];
  categories: Category[];
  onRemove: (filter: RemovableSearchFilter) => void;
  onClearAll: () => void;
}

/**
 * Filters that are on, each removable on its own, plus "Clear all".
 * One scrolling row on phones and tablets (chip rows never wrap there), wrapping on desktop.
 */
export function ActiveFilterChips({
  filters,
  activeFilters,
  cities,
  categories,
  onRemove,
  onClearAll,
}: ActiveFilterChipsProps) {
  const t = useTranslations("Search");
  const { activeFilterLabel } = useSearchFilterLabels({ cities, categories });

  if (activeFilters.length === 0) return null;

  return (
    <div className="-mx-margin-mobile flex items-center gap-x-sm overflow-x-auto px-margin-mobile scrollbar-none md:-mx-margin-desktop md:px-margin-desktop lg:mx-0 lg:flex-wrap lg:px-0">
      <ul aria-label={t("activeFiltersLabel")} className="flex shrink-0 gap-x-sm lg:shrink lg:flex-wrap">
        {activeFilters.map((filter) => {
          const label = activeFilterLabel(filter, filters);
          return (
            <li key={filter} className="shrink-0">
              <button
                type="button"
                onClick={() => onRemove(filter)}
                aria-label={t("removeFilter", { label })}
                className="group inline-flex min-h-tap-min items-center"
              >
                <span className="inline-flex h-[36px] items-center gap-xs rounded-sm border border-border-strong bg-surface pr-sm pl-md text-label-md text-ink transition-colors duration-120 ease-out group-hover:border-ink">
                  {/* A long keyword is cut so one chip cannot push the others out of view. */}
                  <span className="max-w-[240px] truncate">{label}</span>
                  <X aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <Button variant="tertiary" onClick={onClearAll} className="shrink-0">
        {t("clearAll")}
      </Button>
    </div>
  );
}
