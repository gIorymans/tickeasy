import { eventDetailPath } from "@/config/routes";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { Link } from "@/i18n/navigation";
import type { EventSummary } from "@/types/catalog";
import { DateStub } from "./date-stub";
import { EventPoster } from "./event-poster";
import { EventPrice } from "./event-price";

/**
 * Schedule-style event row (DESIGN.md `event-row`): date stub, 16:9 poster, name
 * clamped to two lines, venue · city and the starting price or sale state.
 * On phones the name and venue span below the poster so long names stay readable.
 */
export function EventRow({
  event,
  isAboveFold = false,
}: {
  event: EventSummary;
  /** Load the poster eagerly; only for a row visible in the first viewport (LCP candidate). */
  isAboveFold?: boolean;
}) {
  const { describeDate } = useEventFormatters();
  const date = event.nextSessionStartsAt ? describeDate(event.nextSessionStartsAt) : null;

  return (
    <Link
      href={eventDetailPath(event.slug)}
      className="grid grid-cols-[64px_112px_minmax(0,1fr)] gap-x-md gap-y-sm bg-surface p-lg md:grid-cols-[64px_200px_minmax(0,1fr)] md:gap-x-lg"
    >
      <div className="col-start-1 row-span-3 row-start-1">
        {date && <DateStub date={date} extraSessionCount={event.extraSessionCount} />}
      </div>
      <EventPoster
        bannerUrl={event.bannerUrl}
        categoryName={event.categoryName}
        sizes="(min-width: 768px) 200px, 112px"
        isAboveFold={isAboveFold}
        className="col-start-2 row-start-1 self-start md:row-span-3"
      />
      <div className="col-start-3 row-start-1 self-start md:row-start-3">
        <EventPrice event={event} />
      </div>
      <p className="col-span-2 col-start-2 row-start-2 line-clamp-2 text-headline-sm break-words text-ink md:col-span-1 md:col-start-3 md:row-start-1">
        {event.name}
      </p>
      <p className="col-span-2 col-start-2 row-start-3 text-body-sm break-words text-ink-subtle md:col-span-1 md:col-start-3 md:row-start-2">
        {event.venueName} · {event.cityName}
      </p>
    </Link>
  );
}
