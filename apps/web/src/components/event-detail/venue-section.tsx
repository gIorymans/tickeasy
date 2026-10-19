import { Navigation } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button-variants";
import type { EventDetail } from "@/types/event-detail";
import { DetailSection } from "./detail-section";
import { VenueMap } from "./venue-map";

/** Google Maps directions URL; works without an API key and opens the app on phones. */
function directionsUrl(latitude: number, longitude: number): string {
  const query = new URLSearchParams({ api: "1", destination: `${latitude},${longitude}` });
  return `https://www.google.com/maps/dir/?${query}`;
}

/** Venue name, address, the tap-to-load map and the "Chỉ đường" link. */
export function VenueSection({ venue }: { venue: EventDetail["venue"] }) {
  const t = useTranslations("EventDetail");

  return (
    <DetailSection id="event-venue" title={t("venueHeading")}>
      <div className="flex flex-col gap-xs">
        <p className="text-label-lg break-words text-ink">
          {venue.name} · {venue.cityName}
        </p>
        <p className="text-body-md break-words text-ink-muted">{venue.address}</p>
      </div>
      <VenueMap latitude={venue.latitude} longitude={venue.longitude} venueName={venue.name} />
      <div>
        <a
          href={directionsUrl(venue.latitude, venue.longitude)}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ variant: "secondary" })}
        >
          <Navigation aria-hidden size={20} strokeWidth={1.75} />
          {t("directions")}
        </a>
      </div>
    </DetailSection>
  );
}
