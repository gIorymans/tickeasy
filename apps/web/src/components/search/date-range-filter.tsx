"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { FilterChip } from "@/components/ui/filter-chip";
import { cn } from "@/lib/cn";
import { isDateKey, todayDateKey } from "@/lib/search/date-range";
import { SEARCH_DATE_PRESETS } from "@/lib/search/search-filters";
import type { SearchFilters } from "@/types/search";
import { FilterGroup, type ChipLayout } from "./filter-group";

type DateFilters = Pick<SearchFilters, "datePreset" | "dateFrom" | "dateTo">;

interface DateRangeFilterProps {
  value: DateFilters;
  onChange: (change: DateFilters) => void;
  chipLayout: ChipLayout;
}

const DATE_INPUT_CLASS =
  "h-3xl w-full min-w-0 rounded-sm border border-border-strong bg-surface px-md text-body-md text-ink focus:border-info focus:ring-1 focus:ring-info focus:outline-none focus-visible:outline-none aria-[invalid=true]:border-danger";

// Without a max, Chrome lets the year segment grow past 4 digits while typing.
const MAX_DATE_KEY = "9999-12-31";

/**
 * Date filter: quick chips (today, this weekend, this month) or a custom range.
 * Native date inputs give phones their own date picker. A reversed range is kept
 * in the fields with an error and is not applied until it is fixed.
 */
export function DateRangeFilter({ value, onChange, chipLayout }: DateRangeFilterProps) {
  const t = useTranslations("Search");
  const fromId = useId();
  const toId = useId();
  const errorId = useId();
  const [draftFrom, setDraftFrom] = useState(value.dateFrom ?? "");
  const [draftTo, setDraftTo] = useState(value.dateTo ?? "");
  const [appliedValue, setAppliedValue] = useState(value);

  // Follow changes made outside the fields (a preset chip, removing the date filter).
  if (value.dateFrom !== appliedValue.dateFrom || value.dateTo !== appliedValue.dateTo) {
    setAppliedValue(value);
    setDraftFrom(value.dateFrom ?? "");
    setDraftTo(value.dateTo ?? "");
  }

  const isReversed = isDateKey(draftFrom) && isDateKey(draftTo) && draftTo < draftFrom;
  const today = todayDateKey();

  /**
   * Keeps whatever the field reports as the draft, but only applies complete dates.
   * Native inputs report intermediate values while the year is typed (e.g. "0202-10-25"
   * or "202026-10-25"); applying those would write a bad URL that the parser then drops,
   * wiping the field. An emptied field clears that bound.
   */
  const applyRange = (from: string, to: string) => {
    setDraftFrom(from);
    setDraftTo(to);
    const isUsable = (date: string) => date === "" || isDateKey(date);
    if (!isUsable(from) || !isUsable(to)) return;
    if (from !== "" && to !== "" && to < from) return;
    const dateFrom = from || null;
    const dateTo = to || null;
    if (dateFrom === value.dateFrom && dateTo === value.dateTo && value.datePreset === null) return;
    onChange({ datePreset: null, dateFrom, dateTo });
  };

  return (
    <FilterGroup
      legend={t("dateLabel")}
      chipLayout={chipLayout}
      footer={
        <div className="mt-sm flex flex-col gap-xs">
          {/* The desktop filter column is too narrow for two native date fields side by side. */}
          <div className={cn("grid gap-sm", chipLayout === "scroll" ? "grid-cols-2" : "grid-cols-1")}>
            <div className="flex min-w-0 flex-col gap-xs">
              <label htmlFor={fromId} className="text-label-md text-ink-muted">
                {t("dateFromLabel")}
              </label>
              <input
                id={fromId}
                type="date"
                min={today}
                max={MAX_DATE_KEY}
                value={draftFrom}
                onChange={(event) => applyRange(event.target.value, draftTo)}
                aria-invalid={isReversed}
                aria-describedby={isReversed ? errorId : undefined}
                className={DATE_INPUT_CLASS}
              />
            </div>
            <div className="flex min-w-0 flex-col gap-xs">
              <label htmlFor={toId} className="text-label-md text-ink-muted">
                {t("dateToLabel")}
              </label>
              <input
                id={toId}
                type="date"
                min={draftFrom || today}
                max={MAX_DATE_KEY}
                value={draftTo}
                onChange={(event) => applyRange(draftFrom, event.target.value)}
                aria-invalid={isReversed}
                aria-describedby={isReversed ? errorId : undefined}
                className={DATE_INPUT_CLASS}
              />
            </div>
          </div>
          {isReversed && (
            <p id={errorId} role="alert" className="text-body-sm text-danger">
              {t("dateRangeInvalid")}
            </p>
          )}
        </div>
      }
    >
      {SEARCH_DATE_PRESETS.map((preset) => {
        const isSelected = value.datePreset === preset;
        return (
          <FilterChip
            key={preset}
            isSelected={isSelected}
            onClick={() =>
              onChange({ datePreset: isSelected ? null : preset, dateFrom: null, dateTo: null })
            }
          >
            {t(`datePreset.${preset}`)}
          </FilterChip>
        );
      })}
    </FilterGroup>
  );
}
