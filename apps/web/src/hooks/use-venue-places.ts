"use client";

import { useEffect, useRef, useState } from "react";
import { GOONG_API_KEY } from "@/config/site";
import type { City } from "@/types/catalog";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { getVenuePlaceDetail, searchVenuePlaces, venueProviderErrorCode, type VenuePrediction, type VenueProviderErrorCode } from "@/services/goong-places-service";

type SearchState = "idle" | "loading" | "ready" | "empty" | "error" | "selecting";
const normalize = (value: string) => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/\b(tp|thanh pho|city|province|tinh)\b/g, "").replace(/[^a-z0-9]/g, "");

/** Debounced Goong search with session tokens, cancellation and stale-response protection. */
export function useVenuePlaces(cities: City[], onSelect: (venue: Partial<EventDraftValues["venue"]>) => void) {
  const [query, setQuery] = useState("");
  const [state, setState] = useState<SearchState>("idle");
  const [errorCode, setErrorCode] = useState<VenueProviderErrorCode>("unavailable");
  const [suggestions, setSuggestions] = useState<VenuePrediction[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const session = useRef<string | null>(null);
  const generation = useRef(0);
  const selection = useRef(0);
  const selectionController = useRef<AbortController | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => () => { selection.current += 1; selectionController.current?.abort(); }, []);
  useEffect(() => {
    if (!GOONG_API_KEY || !query.trim() || !open) return;
    const request = ++generation.current;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setState("loading");
      try {
        session.current ??= crypto.randomUUID();
        const predictions = await searchVenuePlaces(query.trim(), session.current, controller.signal);
        if (request !== generation.current) return;
        setSuggestions(predictions); setActiveIndex(-1); setState(predictions.length ? "ready" : "empty");
      } catch (error) {
        if (!controller.signal.aborted && request === generation.current) {
          setSuggestions([]); setErrorCode(venueProviderErrorCode(error)); setState("error");
        }
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); generation.current += 1; };
  }, [query, open, revision]);

  const select = async (prediction: VenuePrediction) => {
    if (!GOONG_API_KEY) return;
    const request = ++selection.current;
    selectionController.current?.abort();
    const controller = new AbortController();
    selectionController.current = controller;
    generation.current += 1; setOpen(false); setState("selecting"); setSuggestions([]);
    try {
      session.current ??= crypto.randomUUID();
      const place = await getVenuePlaceDetail(prediction.place_id, session.current, controller.signal);
      if (request !== selection.current) return;
      const province = place.compound?.province || prediction.compound?.province || place.formatted_address.split(",").at(-1)?.trim() || "";
      const city = cities.find((candidate) => normalize(province) === normalize(candidate.name));
      onSelect({
        name: { vi: place.name, en: place.name },
        address: { vi: place.formatted_address, en: place.formatted_address },
        cityCode: city?.code ?? province,
        cityName: { vi: province, en: province },
        latitude: place.geometry.location.lat,
        longitude: place.geometry.location.lng,
      });
      session.current = null; setQuery(prediction.description); setState("idle");
    } catch (error) {
      if (!controller.signal.aborted && request === selection.current) { setErrorCode(venueProviderErrorCode(error)); setState("error"); }
    }
  };
  return { query, state, errorCode, suggestions, open, activeIndex, setActiveIndex, setOpen, ready: Boolean(GOONG_API_KEY), select,
    change: (value: string) => {
      selection.current += 1; selectionController.current?.abort(); generation.current += 1;
      setQuery(value); setOpen(Boolean(value.trim())); setState("idle"); setSuggestions([]); setActiveIndex(-1);
      if (!value.trim()) session.current = null;
    },
    retry: () => { setState("idle"); setOpen(Boolean(query.trim())); setRevision((value) => value + 1); },
  };
}
