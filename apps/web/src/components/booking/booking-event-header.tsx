import { useTranslations } from "next-intl";
import { SESSIONS_SECTION_ID } from "@/components/event-detail/section-ids";
import { ButtonLink } from "@/components/ui/button-link";
import { eventSessionPath } from "@/config/routes";
import { useEventFormatters } from "@/hooks/use-event-formatters";

interface BookingEventHeaderProps {
  eventSlug: string;
  eventName: string;
  venueName: string;
  sessionId: string;
  sessionStartsAt: string;
}

/** Event name, the session being booked and "Đổi suất diễn" back to the event's schedule. */
export function BookingEventHeader({ eventSlug, eventName, venueName, sessionId, sessionStartsAt }: BookingEventHeaderProps) {
  const t = useTranslations("Booking.header");
  const { formatDateTime } = useEventFormatters();

  return (
    <header className="flex flex-col gap-lg md:flex-row md:items-end md:justify-between md:gap-xl">
      <div className="flex min-w-0 flex-col gap-sm">
        <h1 className="text-headline-md break-words text-ink lg:text-headline-lg">{eventName}</h1>
        <p className="flex flex-wrap items-baseline gap-x-sm gap-y-xs">
          <span className="text-body-sm text-ink-subtle">{t("sessionLabel")}</span>
          <span className="text-stub-meta text-ink">{formatDateTime(sessionStartsAt)}</span>
        </p>
        {venueName !== "" && <p className="text-body-sm break-words text-ink-subtle">{venueName}</p>}
      </div>
      {eventSlug !== "" && (
        <ButtonLink
          href={`${eventSessionPath(eventSlug, sessionId)}#${SESSIONS_SECTION_ID}`}
          variant="secondary"
          className="self-start md:shrink-0 md:self-auto"
        >
          {t("changeSession")}
        </ButtonLink>
      )}
    </header>
  );
}
