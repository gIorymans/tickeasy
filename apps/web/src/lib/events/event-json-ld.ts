import type { SessionOption, TicketClassOffer } from "./event-detail-state";
import type { EventDetail } from "@/types/event-detail";

const SCHEMA = "https://schema.org";

function absoluteUrl(path: string, siteUrl: string | null): string | undefined {
  if (/^https?:\/\//.test(path)) return path;
  return siteUrl ? `${siteUrl}${path}` : undefined;
}

interface EventJsonLdInput {
  event: EventDetail;
  sessions: SessionOption[];
  offers: TicketClassOffer[];
  /** Plain-text description. */
  description: string;
  /** Localized page path, e.g. `/en/events/slug`. */
  pagePath: string;
  siteUrl: string | null;
}

/**
 * schema.org `Event` objects, one per session as search engines expect for recurring shows.
 * Uses the upcoming sessions, or every session once the event is over.
 */
export function buildEventJsonLd({
  event,
  sessions,
  offers,
  description,
  pagePath,
  siteUrl,
}: EventJsonLdInput): Record<string, unknown>[] {
  const url = absoluteUrl(pagePath, siteUrl);
  const image = event.bannerUrl ? absoluteUrl(event.bannerUrl, siteUrl) : undefined;
  const prices = offers.map((offer) => offer.currentPrice);
  const hasStock = sessions.some((session) => session.isSelectable);
  const occurrences =
    sessions.length > 0
      ? sessions.map((session) => ({ ...session, isCancelled: session.state === "CANCELLED" }))
      : event.sessions.map((session) => ({ ...session, isCancelled: session.status === "CANCELLED" }));

  return occurrences.map((session) => ({
    "@context": SCHEMA,
    "@type": "Event",
    name: event.name,
    description,
    startDate: session.startsAt,
    endDate: session.endsAt,
    eventStatus:
      event.status === "CANCELLED" || session.isCancelled
        ? `${SCHEMA}/EventCancelled`
        : `${SCHEMA}/EventScheduled`,
    eventAttendanceMode: `${SCHEMA}/OfflineEventAttendanceMode`,
    ...(image && { image: [image] }),
    ...(url && { url }),
    location: {
      "@type": "Place",
      name: event.venue.name,
      address: {
        "@type": "PostalAddress",
        streetAddress: event.venue.address,
        addressLocality: event.venue.cityName,
        addressCountry: "VN",
      },
      geo: {
        "@type": "GeoCoordinates",
        latitude: event.venue.latitude,
        longitude: event.venue.longitude,
      },
    },
    ...(event.organizer && { organizer: { "@type": "Organization", name: event.organizer.name } }),
    ...(prices.length > 0 && {
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: "VND",
        lowPrice: Math.min(...prices),
        highPrice: Math.max(...prices),
        offerCount: prices.length,
        availability: hasStock ? `${SCHEMA}/InStock` : `${SCHEMA}/SoldOut`,
        validFrom: event.saleStartAt,
        ...(url && { url }),
      },
    }),
  }));
}

/**
 * Serializes JSON-LD for an inline `<script>`. `<` is escaped so organizer text cannot
 * close the script element (Next.js JSON-LD guide).
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
