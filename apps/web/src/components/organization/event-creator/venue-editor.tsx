"use client";

import { APIProvider } from "@vis.gl/react-google-maps";
import { useLocale } from "next-intl";
import { useState } from "react";
import { useFormContext } from "react-hook-form";
import { GOOGLE_MAPS_API_KEY } from "@/config/site";
import type { City } from "@/types/catalog";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { CREATOR_INPUT, BilingualTextField } from "./creator-fields";
import { useCreatorCopy } from "./creator-copy";
import { LocationMap } from "./location-map";
import { PlaceSearch } from "./place-search";

/** Search-first venue entry; coordinates are retained in state without manual numeric fields. */
export function VenueEditor({ cities }: { cities: City[] }) {
  const t = useCreatorCopy();
  const locale = useLocale();
  const { register, watch, setValue } = useFormContext<EventDraftValues>();
  const [latitude, longitude, cityCode, cityName] = watch(["venue.latitude", "venue.longitude", "venue.cityCode", "venue.cityName"]);
  const [mapState, setMapState] = useState<"loading" | "ready" | "error">("loading");
  const numericOptions = { setValueAs: (value: string) => value === "" ? null : Number(value) };
  const details = <>
    <BilingualTextField path="venue.name" label={t.labels.venueName} />
    <div className="flex flex-col gap-sm"><label htmlFor="draft-venue.cityCode" className="text-label-md">{t.labels.city}</label>
      <select id="draft-venue.cityCode" {...register("venue.cityCode")} value={cityCode} className={CREATOR_INPUT} onChange={(event) => { setValue("venue.cityCode", event.target.value, { shouldDirty: true }); setValue("venue.cityName", { vi: "", en: "" }, { shouldDirty: true }); }}>
        <option value="">{t.chooseCity}</option>{cityCode && !cities.some((city) => city.code === cityCode) && <option value={cityCode}>{cityName?.[locale === "en" ? "en" : "vi"] || cityCode}</option>}{cities.map((city) => <option key={city.code} value={city.code}>{city.name}</option>)}
      </select>
    </div>
    <BilingualTextField path="venue.address" label={t.labels.address} />
  </>;
  return <section className="flex flex-col gap-xl border-t border-border pt-2xl" aria-labelledby="venue-editor-title">
    <div className="flex flex-col gap-sm"><h2 id="venue-editor-title" className="text-headline-sm">{t.venue}</h2><p className="text-body-sm text-ink-subtle">{t.venueHint}</p></div>
    {GOOGLE_MAPS_API_KEY ? <APIProvider apiKey={GOOGLE_MAPS_API_KEY} language="vi" region="VN" onLoad={() => setMapState("ready")} onError={() => setMapState("error")}>
      {mapState === "loading" && <p role="status" className="text-body-sm text-ink-subtle">{t.mapLoading}</p>}
      {mapState === "error" && <p role="alert" className="text-body-sm text-danger">{t.mapFailed}</p>}
      <PlaceSearch cities={cities} />
      {details}
      <p className="text-body-sm text-ink-subtle">{t.placeReview}</p>
      <div id="draft-venue.latitude" className="flex flex-col gap-sm"><LocationMap latitude={latitude} longitude={longitude} onSelect={(lat, lng) => { setValue("venue.latitude", Number(lat.toFixed(6)), { shouldDirty: true }); setValue("venue.longitude", Number(lng.toFixed(6)), { shouldDirty: true }); }} /></div>
    </APIProvider> : <>
      <div className="flex flex-col gap-sm"><label htmlFor="venue-place-search" className="text-label-md">{t.placeSearch}</label><input id="venue-place-search" disabled placeholder={t.placePlaceholder} className={CREATOR_INPUT} aria-describedby="venue-map-missing" /><p id="venue-map-missing" role="status" className="bg-neutral p-lg text-body-sm text-ink-muted">{t.mapMissing}</p></div>
      {details}
      <div id="draft-venue.latitude" className="bg-neutral p-lg text-body-sm text-ink-subtle">{t.mapSelect}</div>
    </>}
    <div className="flex flex-col gap-sm"><label htmlFor="draft-venue.maxCapacity" className="text-label-md">{t.labels.capacity}</label>
      <div className="flex items-center gap-md"><input id="draft-venue.maxCapacity" type="number" min={1} step={1} inputMode="numeric" {...register("venue.maxCapacity", numericOptions)} className={CREATOR_INPUT} aria-describedby="capacity-hint" /><span className="text-body-sm text-ink-subtle">{t.capacityUnit}</span></div>
      <p id="capacity-hint" className="text-body-sm text-ink-subtle">{t.capacityHint}</p>
    </div>
  </section>;
}
