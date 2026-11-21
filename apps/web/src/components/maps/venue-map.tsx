"use client";

import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { GOONG_MAPTILES_KEY } from "@/config/site";
import type { GoongMapStatus } from "./goong-map";

// The map library, its CSS and the Goong tiles are fetched only once the block nears the viewport,
// so a visit that never scrolls to the venue does not spend a Goong map load.
const GoongMap = dynamic(() => import("./goong-map").then((module) => module.GoongMap), { ssr: false });

interface VenueMapProps {
  latitude: number;
  longitude: number;
  venueName: string;
}

/**
 * Venue map that opens on its own when scrolled into view. Without a Goong Maptiles key the block
 * is omitted and the section keeps the address and the "Chỉ đường" link.
 */
export function VenueMap({ latitude, longitude, venueName }: VenueMapProps) {
  const t = useTranslations("VenueMap");
  const blockRef = useRef<HTMLDivElement>(null);
  const [isVisible, setVisible] = useState(false);
  const [status, setStatus] = useState<GoongMapStatus | "loading">("loading");

  useEffect(() => {
    const block = blockRef.current;
    if (!block || isVisible) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setVisible(true);
      },
      { rootMargin: "200px" },
    );
    observer.observe(block);
    return () => observer.disconnect();
  }, [isVisible]);

  if (!GOONG_MAPTILES_KEY) return null;

  return (
    <div
      ref={blockRef}
      className="relative -mx-margin-mobile aspect-video overflow-hidden bg-border md:mx-0 md:rounded-md"
    >
      {isVisible && (
        <GoongMap
          latitude={latitude}
          longitude={longitude}
          label={t("label", { venue: venueName })}
          onStatusChange={setStatus}
        />
      )}
      {status !== "ready" && (
        <p
          role={status === "error" ? "alert" : "status"}
          className="absolute inset-0 flex items-center justify-center p-lg text-center text-body-sm text-ink-muted"
        >
          {status === "error" ? t("failed") : t("loading")}
        </p>
      )}
    </div>
  );
}
