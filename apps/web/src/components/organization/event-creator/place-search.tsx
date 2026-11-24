"use client";

import type { ReactNode } from "react";
import { useFormContext } from "react-hook-form";
import { useVenuePlaces } from "@/hooks/use-venue-places";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import type { City } from "@/types/catalog";
import { Button } from "@/components/ui/button";
import { CREATOR_INPUT } from "./creator-fields";
import { useCreatorCopy } from "./creator-copy";

/** Accessible prediction list backed by the configured Goong Places API. */
export function PlaceSearch({ cities, action, onSelected }: { cities: City[]; action?: ReactNode; onSelected?: () => void }) {
  const t = useCreatorCopy();
  const { getValues, setValue } = useFormContext<EventDraftValues>();
  const search = useVenuePlaces(cities, (venue) => { setValue("venue", { ...getValues("venue"), ...venue }, { shouldDirty: true }); onSelected?.(); });
  const expanded = search.open && search.suggestions.length > 0;
  return <div className="relative flex min-w-0 flex-col gap-sm" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) search.setOpen(false); }}>
    <label htmlFor="venue-place-search" className="text-label-md">{t.placeSearch}</label>
    <div className="flex items-start gap-md"><input id="venue-place-search" role="combobox" autoComplete="off" aria-autocomplete="list" aria-expanded={expanded} aria-controls="venue-place-options" aria-activedescendant={expanded && search.activeIndex >= 0 ? `venue-place-option-${search.activeIndex}` : undefined} className={`${CREATOR_INPUT} min-w-0 flex-1`} placeholder={t.placePlaceholder} disabled={!search.ready || search.state === "selecting"} value={search.query} onChange={(event) => search.change(event.target.value)} onFocus={() => { if (search.query.trim()) search.setOpen(true); }}
      onKeyDown={(event) => {
        if (event.key === "Escape") { event.preventDefault(); search.setOpen(false); }
        if (["ArrowDown", "ArrowUp"].includes(event.key) && search.suggestions.length) { event.preventDefault(); search.setOpen(true); search.setActiveIndex((search.activeIndex + (event.key === "ArrowDown" ? 1 : -1) + search.suggestions.length) % search.suggestions.length); }
        if (event.key === "Enter") { event.preventDefault(); if (expanded && search.activeIndex >= 0) void search.select(search.suggestions[search.activeIndex]); }
      }} />{action}</div>
    {(search.state === "loading" || search.state === "selecting") && <p role="status" className="text-body-sm text-ink-subtle">{search.state === "selecting" ? t.placeDetails : t.placeLoading}</p>}
    {search.state === "empty" && search.open && <p role="status" className="text-body-sm text-ink-subtle">{t.placeEmpty}</p>}
    {search.state === "error" && <div role="alert" className="flex flex-col items-start gap-sm"><p className="text-body-sm text-danger">{t.placeFailed}</p><Button variant="tertiary" size="compact" onClick={search.retry}>{t.retry}</Button></div>}
    {expanded && <div className="border border-border-strong bg-surface"><ul id="venue-place-options" role="listbox" aria-label={t.placeSearch} className="max-h-[320px] overflow-y-auto">{search.suggestions.map((prediction, index) => <li key={prediction.place_id} id={`venue-place-option-${index}`} role="option" aria-selected={search.activeIndex === index} onMouseDown={(event) => event.preventDefault()} onClick={() => void search.select(prediction)} className={`min-h-tap-min cursor-pointer border-b border-border p-md text-body-sm break-words hover:bg-neutral ${search.activeIndex === index ? "bg-neutral" : ""}`}>{prediction.description}</li>)}</ul><p className="px-md py-sm text-body-sm text-ink-subtle">Goong Maps</p></div>}
  </div>;
}
