"use client";

import { Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { FilterChip } from "@/components/ui/filter-chip";
import { EVENT_FILTER_STATES, type OrgEventFilter } from "@/lib/organization/event-list";
import type { OrgEventListItem } from "@/types/organization";

interface EventListFiltersProps {
  events: OrgEventListItem[];
  keyword: string;
  filter: OrgEventFilter;
  onKeywordChange: (value: string) => void;
  onFilterChange: (value: OrgEventFilter) => void;
}

/** Status chips use the shared 44px hit area; name search is accent-insensitive. */
export function EventListFilters({ events, keyword, filter, onKeywordChange, onFilterChange }: EventListFiltersProps) {
  const t = useTranslations("OrgEventList");
  const stateText = useTranslations("EventProfile.state");
  return <div className="flex min-w-0 flex-col gap-lg">
    <div className="flex min-w-0 gap-sm overflow-x-auto pb-xs" role="group" aria-label={t("filterLabel")}>
      <FilterChip isSelected={filter === "all"} onClick={() => onFilterChange("all")}>{t("all")} <span className="tabular-nums">{events.length}</span></FilterChip>
      {EVENT_FILTER_STATES.map((state) => {
        const count = events.filter((event) => event.state === state).length;
        if (count === 0 && filter !== state) return null;
        return <FilterChip key={state} isSelected={filter === state} onClick={() => onFilterChange(state)}>
          {stateText(state)} <span className="tabular-nums">{count}</span>
        </FilterChip>;
      })}
    </div>
    <div className="flex w-full max-w-reading-max flex-col gap-sm md:w-1/3">
      <label htmlFor="org-event-search" className="text-label-md text-ink-muted">{t("searchLabel")}</label>
      <div className="relative">
        <Search aria-hidden size={20} strokeWidth={1.75} className="pointer-events-none absolute top-md left-md text-ink-subtle" />
        <input id="org-event-search" type="search" value={keyword} maxLength={120}
          onChange={(event) => onKeywordChange(event.target.value)} placeholder={t("searchPlaceholder")}
          className="h-tap-min w-full appearance-none rounded-sm border border-border-strong bg-surface pr-3xl pl-3xl text-body-md text-ink [&::-webkit-search-cancel-button]:appearance-none" />
        {keyword && <button type="button" onClick={() => onKeywordChange("")} aria-label={t("clearSearch")}
          className="absolute top-0 right-0 flex size-tap-min items-center justify-center text-ink-muted"><X aria-hidden size={20} strokeWidth={1.75} /></button>}
      </div>
    </div>
  </div>;
}
