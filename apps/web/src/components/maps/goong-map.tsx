"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MapLibreMap, Marker, RequestParameters } from "maplibre-gl";
import { useEffect, useRef } from "react";
import { GOONG_MAPTILES_KEY } from "@/config/site";
import { cn } from "@/lib/cn";

const GOONG_STYLE_URL = "https://tiles.goong.io/assets/goong_map_web.json";

export type GoongMapStatus = "ready" | "error";

interface GoongMapProps {
  latitude: number;
  longitude: number;
  /** Accessible name of the map region. */
  label: string;
  zoom?: number;
  /** When set, the marker is draggable and a tap on the map moves it. */
  onSelect?: (latitude: number, longitude: number) => void;
  onStatusChange?: (status: GoongMapStatus) => void;
  className?: string;
}

/** Adds the Maptiles key to every Goong resource (style, tiles, sprites, glyphs) that lacks it. */
function withGoongKey(apiKey: string) {
  return (url: string): RequestParameters => {
    const target = new URL(url);
    if (target.hostname.endsWith("goong.io") && !target.searchParams.has("api_key")) {
      target.searchParams.set("api_key", apiKey);
    }
    return { url: target.toString() };
  };
}

/**
 * Goong map (MapLibre) centred on one point with a marker. maplibre-gl is imported on mount, so
 * the library is only fetched by pages that render a map. Renders nothing without a Maptiles key.
 */
export function GoongMap({ latitude, longitude, label, zoom = 16, onSelect, onStatusChange, className }: GoongMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const onSelectRef = useRef(onSelect);
  const onStatusRef = useRef(onStatusChange);
  const initialPosition = useRef({ latitude, longitude, zoom });
  const isSelectable = Boolean(onSelect);

  useEffect(() => {
    onSelectRef.current = onSelect;
    onStatusRef.current = onStatusChange;
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !GOONG_MAPTILES_KEY) return;
    let cancelled = false;
    let loaded = false;

    import("maplibre-gl")
      .then((maplibre) => {
        if (cancelled) return;
        // The library resolves its worker next to its own module, which the bundler moves; point at the asset instead.
        maplibre.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);
        const { latitude: lat, longitude: lng, zoom: initialZoom } = initialPosition.current;
        const map = new maplibre.Map({
          container,
          style: GOONG_STYLE_URL,
          center: [lng, lat],
          zoom: initialZoom,
          cooperativeGestures: true,
          transformRequest: withGoongKey(GOONG_MAPTILES_KEY!),
        });
        map.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
        const marker = new maplibre.Marker({ draggable: isSelectable }).setLngLat([lng, lat]).addTo(map);
        marker.on("dragend", () => {
          const position = marker.getLngLat();
          onSelectRef.current?.(position.lat, position.lng);
        });
        if (isSelectable) {
          map.on("click", (event) => onSelectRef.current?.(event.lngLat.lat, event.lngLat.lng));
        }
        map.once("load", () => {
          loaded = true;
          onStatusRef.current?.("ready");
        });
        // Tile errors after the first render are left to MapLibre; only a failed style load blocks the map.
        map.on("error", () => {
          if (!loaded) onStatusRef.current?.("error");
        });
        mapRef.current = map;
        markerRef.current = marker;
      })
      .catch(() => {
        if (!cancelled) onStatusRef.current?.("error");
      });

    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [isSelectable]);

  // Follow the selected place; the user keeps control of the zoom level.
  useEffect(() => {
    markerRef.current?.setLngLat([longitude, latitude]);
    mapRef.current?.panTo([longitude, latitude]);
  }, [latitude, longitude]);

  if (!GOONG_MAPTILES_KEY) return null;
  return <div ref={containerRef} role="region" aria-label={label} className={cn("size-full", className)} />;
}
