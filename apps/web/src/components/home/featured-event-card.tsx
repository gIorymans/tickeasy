import { EventPoster } from "@/components/events/event-poster";
import { eventDetailPath } from "@/config/routes";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { Link } from "@/i18n/navigation";
import type { EventSummary } from "@/types/catalog";

interface FeaturedEventCardProps {
  event: EventSummary;
  isAboveFold: boolean;
}

/** One featured poster; name and date sit below the banner, never on it. */
export function FeaturedEventCard({ event, isAboveFold }: FeaturedEventCardProps) {
  const { describeDate } = useEventFormatters();
  const date = event.nextSessionStartsAt ? describeDate(event.nextSessionStartsAt).longDate : null;

  return (
    <Link href={eventDetailPath(event.slug)} className="flex flex-col gap-sm rounded-md">
      <EventPoster
        bannerUrl={event.bannerUrl}
        categoryName={event.categoryName}
        sizes="(min-width: 1280px) 384px, (min-width: 768px) 33vw, 85vw"
        isAboveFold={isAboveFold}
      />
      <p className="line-clamp-2 text-headline-sm break-words text-ink">{event.name}</p>
      <p className="text-body-sm text-ink-subtle">
        {date ? `${date} · ${event.cityName}` : event.cityName}
      </p>
    </Link>
  );
}
