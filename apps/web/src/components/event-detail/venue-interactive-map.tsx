"use client";

import { APIProvider, Map, Marker } from "@vis.gl/react-google-maps";
import { useLocale } from "next-intl";

const INTERACTIVE_MAP_ZOOM = 16;

interface VenueInteractiveMapProps {
  apiKey: string;
  latitude: number;
  longitude: number;
  venueName: string;
}

/** Interactive Google Map of the venue; imported on demand by `VenueMap`. */
export function VenueInteractiveMap({ apiKey, latitude, longitude, venueName }: VenueInteractiveMapProps) {
  const locale = useLocale();
  const position = { lat: latitude, lng: longitude };

  return (
    <APIProvider apiKey={apiKey} language={locale} region="VN">
      <Map
        defaultCenter={position}
        defaultZoom={INTERACTIVE_MAP_ZOOM}
        gestureHandling="cooperative"
        className="size-full"
      >
        <Marker position={position} title={venueName} />
      </Map>
    </APIProvider>
  );
}
