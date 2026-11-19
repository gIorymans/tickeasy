"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { GoongMapStatus } from "@/components/maps/goong-map";
import { useCreatorCopy } from "./creator-copy";

const GoongMap = dynamic(() => import("@/components/maps/goong-map").then((module) => module.GoongMap), { ssr: false });

/** Preview follows the selected place; dragging the pin or tapping the map refines it. */
export function LocationMap({ latitude, longitude, onSelect }: {
  latitude: number | null; longitude: number | null; onSelect: (lat: number, lng: number) => void;
}) {
  const t = useCreatorCopy();
  const [status, setStatus] = useState<GoongMapStatus | "loading">("loading");
  const hasPosition = latitude !== null && longitude !== null && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
  if (!hasPosition) return <p className="bg-neutral p-lg text-body-sm text-ink-subtle">{t.mapSelect}</p>;
  return <div className="flex flex-col gap-sm">
    {status === "error"
      ? <p role="alert" className="text-body-sm text-danger">{t.mapFailed}</p>
      : <p role="status" className="text-body-sm text-ink-subtle">{status === "loading" ? t.mapLoading : t.mapReady}</p>}
    <div className="aspect-video overflow-hidden rounded-md bg-neutral">
      <GoongMap latitude={latitude} longitude={longitude} label={t.venue} onSelect={onSelect} onStatusChange={setStatus} />
    </div>
  </div>;
}
