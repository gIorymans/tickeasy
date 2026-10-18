import { eventDetailPath } from "@/config/routes";
import { SITE_URL } from "@/config/site";
import { getPathname } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { SessionOption, TicketClassOffer } from "@/lib/events/event-detail-state";
import { buildEventJsonLd, serializeJsonLd } from "@/lib/events/event-json-ld";
import { htmlToPlainText } from "@/lib/format/html-text";
import type { EventDetail } from "@/types/event-detail";

interface EventJsonLdProps {
  event: EventDetail;
  sessions: SessionOption[];
  offers: TicketClassOffer[];
  locale: AppLocale;
}

/** schema.org `Event` structured data for search engines. */
export function EventJsonLd({ event, sessions, offers, locale }: EventJsonLdProps) {
  const data = buildEventJsonLd({
    event,
    sessions,
    offers,
    description: htmlToPlainText(event.descriptionHtml),
    pagePath: getPathname({ href: eventDetailPath(event.slug), locale }),
    siteUrl: SITE_URL,
  });

  return (
    <script
      type="application/ld+json"
      // Escaped by serializeJsonLd; React would otherwise HTML-escape the JSON.
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
