"use client";

import { MapPin } from "lucide-react";
import { useLocale } from "next-intl";
import { useRef, useState } from "react";
import { useFormContext } from "react-hook-form";
import { GOONG_API_KEY, GOONG_MAPTILES_KEY } from "@/config/site";
import type { City } from "@/types/catalog";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { Button } from "@/components/ui/button";
import { reverseGeocodeVenue } from "@/services/goong-places-service";
import { CREATOR_INPUT, LocalizedTextField } from "./creator-fields";
import { useCreatorCopy } from "./creator-copy";
import { LocationMap } from "./location-map";
import { PlaceSearch } from "./place-search";

/** Search-first venue entry; coordinates are typed by hand only while the map or search provider is not configured. */
export function VenueEditor({ cities }: { cities: City[] }) {
  const t = useCreatorCopy();
  const locale = useLocale();
  const { register, watch, setValue, getValues } = useFormContext<EventDraftValues>();
  const [latitude, longitude, cityCode, cityName] = watch(["venue.latitude", "venue.longitude", "venue.cityCode", "venue.cityName"]);
  const [picking, setPicking] = useState(false);
  const [mapHidden, setMapHidden] = useState(false);
  const [reverseFailed, setReverseFailed] = useState(false);
  const reverseController = useRef<AbortController | null>(null);
  const [venueName, venueAddress] = watch(["venue.name", "venue.address"]);
  const hasVenue = latitude !== null && longitude !== null || Boolean(venueName?.vi || venueName?.en || venueAddress?.vi || venueAddress?.en);
  const mapVisible = hasVenue ? !mapHidden : picking;
  const toggleMap = () => { setPicking(!mapVisible); setMapHidden(mapVisible); };
  const pickPoint = async (lat: number, lng: number) => {
    const roundedLat = Number(lat.toFixed(6)), roundedLng = Number(lng.toFixed(6));
    setValue("venue.latitude", roundedLat, { shouldDirty: true }); setValue("venue.longitude", roundedLng, { shouldDirty: true });
    reverseController.current?.abort();
    const controller = new AbortController(); reverseController.current = controller;
    try {
      const found = await reverseGeocodeVenue(roundedLat, roundedLng, controller.signal);
      if (controller.signal.aborted) return;
      if (!found) { setReverseFailed(true); return; }
      setReverseFailed(false);
      const city = cities.find((candidate) => candidate.name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "") === found.province.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, ""));
      const current = getValues("venue");
      setValue("venue", { ...current, name: found.name ? { vi: found.name, en: found.name } : current.name, address: { vi: found.address, en: found.address }, cityCode: city?.code ?? found.province, cityName: { vi: found.province, en: found.province }, latitude: roundedLat, longitude: roundedLng }, { shouldDirty: true });
    } catch { if (!controller.signal.aborted) setReverseFailed(true); }
  };
  const numericOptions = { setValueAs: (value: string) => value === "" ? null : Number(value) };
  const coordinateInputs = <div className="grid grid-cols-1 gap-lg md:grid-cols-2">
    <div className="flex flex-col gap-sm"><label htmlFor="draft-venue.latitude" className="text-label-md">{t.latitude}</label><input id="draft-venue.latitude" type="number" min={-90} max={90} step="any" {...register("venue.latitude", numericOptions)} className={CREATOR_INPUT} /></div>
    <div className="flex flex-col gap-sm"><label htmlFor="draft-venue.longitude" className="text-label-md">{t.longitude}</label><input id="draft-venue.longitude" type="number" min={-180} max={180} step="any" {...register("venue.longitude", numericOptions)} className={CREATOR_INPUT} /></div>
  </div>;
  const details = <>
    <LocalizedTextField path="venue.name" label={t.labels.venueName} />
    <div className="flex flex-col gap-sm"><label htmlFor="draft-venue.cityCode" className="text-label-md">{t.labels.city}</label>
      <select id="draft-venue.cityCode" {...register("venue.cityCode")} value={cityCode} className={CREATOR_INPUT} onChange={(event) => { setValue("venue.cityCode", event.target.value, { shouldDirty: true }); setValue("venue.cityName", { vi: "", en: "" }, { shouldDirty: true }); }}>
        <option value="">{t.chooseCity}</option>{cityCode && !cities.some((city) => city.code === cityCode) && <option value={cityCode}>{cityName?.[locale === "en" ? "en" : "vi"] || cityCode}</option>}{cities.map((city) => <option key={city.code} value={city.code}>{city.name}</option>)}
      </select>
    </div>
    <LocalizedTextField path="venue.address" label={t.labels.address} />
  </>;
  return <section className="flex flex-col gap-xl border-t border-border pt-2xl" aria-labelledby="venue-editor-title">
    <div className="flex flex-col gap-sm"><h2 id="venue-editor-title" className="text-headline-sm">{t.venue}</h2><p className="text-body-sm text-ink-subtle">{t.venueHint}</p></div>
    {GOONG_API_KEY && GOONG_MAPTILES_KEY ? <>
      <PlaceSearch cities={cities} onSelected={() => setMapHidden(false)} action={<Button variant="secondary" size="compact" aria-expanded={mapVisible} className="min-h-tap-min shrink-0" onClick={toggleMap}><MapPin aria-hidden="true" className="size-5" />{mapVisible ? t.hideMap : t.pickOnMap}</Button>} />
      {reverseFailed && <p role="alert" className="text-body-sm text-danger">{t.reverseFailed}</p>}
      {mapVisible && <div id="draft-venue.latitude" className="flex flex-col gap-sm"><LocationMap latitude={latitude ?? (picking ? 10.7769 : null)} longitude={longitude ?? (picking ? 106.7009 : null)} onSelect={(lat, lng) => void pickPoint(lat, lng)} /></div>}
      {hasVenue && details}
    </> : <>
      <div className="flex flex-col gap-sm"><label htmlFor="venue-place-search" className="text-label-md">{t.placeSearch}</label><input id="venue-place-search" disabled placeholder={t.placePlaceholder} className={CREATOR_INPUT} aria-describedby="venue-map-missing" /><p id="venue-map-missing" role="status" className="bg-neutral p-lg text-body-sm text-ink-muted">{t.mapMissing}</p></div>
      {details}
      {coordinateInputs}
    </>}
    <div className="flex flex-col gap-sm"><label htmlFor="draft-venue.maxCapacity" className="text-label-md">{t.labels.capacity}</label>
      <div className="flex items-center gap-md"><input id="draft-venue.maxCapacity" type="number" min={1} step={1} inputMode="numeric" {...register("venue.maxCapacity", numericOptions)} aria-describedby="draft-venue.maxCapacity-hint" className={CREATOR_INPUT} /><span className="text-body-sm text-ink-subtle">{t.capacityUnit}</span></div>
      <p id="draft-venue.maxCapacity-hint" className="text-body-sm text-ink-subtle">{t.labels.capacityOptional}</p>
    </div>
  </section>;
}
