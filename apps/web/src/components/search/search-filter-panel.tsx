"use client";

import { MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import { FilterChip } from "@/components/ui/filter-chip";
import { SelectField } from "@/components/ui/select-field";
import { ALL_CITIES_KEY, PRICE_RANGE_PRESETS } from "@/config/search";
import { useSearchFilterLabels } from "@/hooks/use-search-filter-labels";
import type { Category, City } from "@/types/catalog";
import type { SearchFilters } from "@/types/search";
import { DateRangeFilter } from "./date-range-filter";
import { FilterGroup, type ChipLayout } from "./filter-group";

export interface SearchFilterPanelProps {
  filters: SearchFilters;
  onChange: (change: Partial<SearchFilters>) => void;
  cities: City[];
  categories: Category[];
  hasCitiesError: boolean;
  hasCategoriesError: boolean;
  chipLayout: ChipLayout;
}

/**
 * City, date, category and price filters. Each change applies at once; the same
 * panel fills the desktop filter column and the phone bottom sheet.
 */
export function SearchFilterPanel({
  filters,
  onChange,
  cities,
  categories,
  hasCitiesError,
  hasCategoriesError,
  chipLayout,
}: SearchFilterPanelProps) {
  const t = useTranslations("Search");
  const { priceRangeLabel } = useSearchFilterLabels({ cities, categories });

  const cityOptions = [
    { id: ALL_CITIES_KEY, label: t("allCities") },
    ...cities.map((city) => ({ id: city.code, label: city.name })),
  ];

  return (
    <div className="flex flex-col gap-xl">
      <div className="flex flex-col gap-xs">
        <SelectField
          label={t("cityLabel")}
          icon={MapPin}
          options={cityOptions}
          value={filters.cityCode ?? ALL_CITIES_KEY}
          onChange={(id) => onChange({ cityCode: id === ALL_CITIES_KEY ? null : id })}
        />
        {hasCitiesError && <p className="text-body-sm text-danger">{t("citiesUnavailable")}</p>}
      </div>

      <DateRangeFilter
        value={{ datePreset: filters.datePreset, dateFrom: filters.dateFrom, dateTo: filters.dateTo }}
        onChange={onChange}
        chipLayout={chipLayout}
      />

      {hasCategoriesError ? (
        <div className="flex flex-col gap-xs">
          <p className="text-label-md text-ink-muted">{t("categoryLabel")}</p>
          <p className="text-body-sm text-danger">{t("categoriesUnavailable")}</p>
        </div>
      ) : (
        categories.length > 0 && (
          <FilterGroup legend={t("categoryLabel")} chipLayout={chipLayout}>
            {categories.map((category) => {
              const isSelected = filters.categorySlug === category.slug;
              return (
                <FilterChip
                  key={category.id}
                  isSelected={isSelected}
                  onClick={() => onChange({ categorySlug: isSelected ? null : category.slug })}
                >
                  {category.name}
                </FilterChip>
              );
            })}
          </FilterGroup>
        )
      )}

      <FilterGroup legend={t("priceLabel")} chipLayout={chipLayout}>
        {PRICE_RANGE_PRESETS.map((preset) => {
          const isSelected = filters.priceMin === preset.min && filters.priceMax === preset.max;
          return (
            <FilterChip
              key={preset.id}
              isSelected={isSelected}
              onClick={() =>
                onChange(
                  isSelected
                    ? { priceMin: null, priceMax: null }
                    : { priceMin: preset.min, priceMax: preset.max },
                )
              }
            >
              {priceRangeLabel(preset.min, preset.max)}
            </FilterChip>
          );
        })}
      </FilterGroup>
    </div>
  );
}
