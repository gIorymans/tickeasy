"use client";

import { Map, Marker, useMap } from "@vis.gl/react-google-maps";
import { useEffect } from "react";
import { useCreatorCopy } from "./creator-copy";

/** Preview follows the selected place, while map panning remains user-controlled. */
export function LocationMap({ latitude, longitude, onSelect }: {
  latitude: number | null; longitude: number | null; onSelect: (lat: number, lng: number) => void;
}) {
  const t = useCreatorCopy();
  const hasPosition = latitude !== null && longitude !== null && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
  if (!hasPosition) return <p className="bg-neutral p-lg text-body-sm text-ink-subtle">{t.mapSelect}</p>;
  return <div className="flex flex-col gap-sm">
    <p className="text-body-sm text-ink-subtle">{t.mapReady}</p>
    <div className="aspect-video overflow-hidden rounded-md bg-neutral">
        <Map defaultCenter={{ lat: latitude, lng: longitude }} defaultZoom={16} gestureHandling="cooperative"
          onClick={(event) => { if (event.detail.latLng) onSelect(event.detail.latLng.lat, event.detail.latLng.lng); }} className="size-full">
          <RecenterMap latitude={latitude} longitude={longitude} />
          <Marker position={{ lat: latitude, lng: longitude }} title={t.venue} draggable onDragEnd={(event) => { if (event.latLng) onSelect(event.latLng.lat(), event.latLng.lng()); }} />
        </Map>
    </div>
  </div>;
}

function RecenterMap({ latitude, longitude }: { latitude: number; longitude: number }) {
  const map = useMap();
  useEffect(() => { map?.panTo({ lat: latitude, lng: longitude }); }, [map, latitude, longitude]);
  return null;
}
