"use client";

import { MapPin } from "lucide-react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { GOOGLE_MAPS_API_KEY } from "@/config/site";

// The Google Maps library and script are only fetched after the buyer taps the static map.
const VenueInteractiveMap = dynamic(
  () => import("./venue-interactive-map").then((module) => module.VenueInteractiveMap),
  { ssr: false, loading: () => <MapLoading /> },
);

function MapLoading() {
  const t = useTranslations("EventDetail");
  return (
    <div role="status" className="flex size-full items-center justify-center text-body-sm text-ink-muted">
      {t("mapLoading")}
    </div>
  );
}

const STATIC_MAP_ZOOM = 15;

/** Google Static Maps image, 640x360 at 2x for a 16:9 block. */
function staticMapUrl(apiKey: string, latitude: number, longitude: number, language: string): string {
  const center = `${latitude},${longitude}`;
  const query = new URLSearchParams({
    center,
    zoom: String(STATIC_MAP_ZOOM),
    size: "640x360",
    scale: "2",
    markers: center,
    language,
    key: apiKey,
  });
  return `https://maps.googleapis.com/maps/api/staticmap?${query}`;
}

interface VenueMapProps {
  latitude: number;
  longitude: number;
  venueName: string;
}

/**
 * Static map first; the interactive Google Map loads only when the buyer taps it
 * (DESIGN.md Imagery). Without a Maps API key the block is omitted and the section
 * keeps the address and the directions link.
 */
export function VenueMap({ latitude, longitude, venueName }: VenueMapProps) {
  const t = useTranslations("EventDetail");
  const locale = useLocale();
  const [isInteractive, setInteractive] = useState(false);

  if (!GOOGLE_MAPS_API_KEY) return null;

  return (
    <div className="relative -mx-margin-mobile aspect-video overflow-hidden bg-border md:mx-0 md:rounded-md">
      {isInteractive ? (
        <VenueInteractiveMap
          apiKey={GOOGLE_MAPS_API_KEY}
          latitude={latitude}
          longitude={longitude}
          venueName={venueName}
        />
      ) : (
        <button
          type="button"
          onClick={() => setInteractive(true)}
          className="group absolute inset-0 cursor-pointer"
        >
          <Image
            src={staticMapUrl(GOOGLE_MAPS_API_KEY, latitude, longitude, locale)}
            alt={t("mapImageAlt", { venue: venueName })}
            fill
            unoptimized
            sizes="(min-width: 1024px) 776px, 100vw"
            className="object-cover"
          />
          <span className="absolute bottom-md left-md inline-flex h-tap-min items-center gap-sm rounded-sm bg-surface px-md text-label-md text-ink shadow-overlay">
            <MapPin aria-hidden size={20} strokeWidth={1.75} />
            {t("mapOpen")}
          </span>
        </button>
      )}
    </div>
  );
}
