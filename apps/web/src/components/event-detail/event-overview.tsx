import { CalendarDays, MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import { EventPrice } from "@/components/events/event-price";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import type { PurchaseBlock, SessionOption } from "@/lib/events/event-detail-state";
import type { EventSaleState } from "@/types/catalog";
import type { EventDetail } from "@/types/event-detail";
import { EventStatusNotice } from "./event-status-notice";
import { ShareEventButton } from "./share-event-button";

interface EventOverviewProps {
  event: EventDetail;
  sessions: SessionOption[];
  purchaseBlock: PurchaseBlock | null;
  fromPrice: number;
}

/** Sale state shown in place of the price; null hides the price (ended event). */
function toPriceState(block: PurchaseBlock | null): EventSaleState | null {
  switch (block?.reason) {
    case "CANCELLED":
      return "CANCELLED";
    case "SALE_PAUSED":
      return "SALE_PAUSED";
    case "SOLD_OUT":
      return "SOLD_OUT";
    case "ENDED":
      return null;
    default:
      return "ON_SALE";
  }
}

/** First session to describe: the nearest upcoming one, else the first of the event. */
function pickHeadlineSession(event: EventDetail, sessions: SessionOption[]) {
  if (sessions[0]) return sessions[0];
  return [...event.sessions].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0] ?? null;
}

/**
 * Name with the organizer right next to it, the status notice, time, venue and starting
 * price. Nothing here is drawn on the banner (DESIGN.md Imagery).
 */
export function EventOverview({ event, sessions, purchaseBlock, fromPrice }: EventOverviewProps) {
  const t = useTranslations("EventDetail");
  const { formatDateTime } = useEventFormatters();
  const headlineSession = pickHeadlineSession(event, sessions);
  const moreSessions = Math.max(sessions.length - 1, 0);
  const priceState = toPriceState(purchaseBlock);

  return (
    <header className="flex flex-col gap-xl">
      <div className="flex flex-col gap-xs">
        <h1 className="text-headline-lg break-words text-ink lg:text-headline-display">{event.name}</h1>
        <p className="text-body-md text-ink-subtle">{t("organizerBy", { name: event.organizer.name })}</p>
      </div>

      <EventStatusNotice block={purchaseBlock} cancellationNotice={event.cancellationNotice} />

      <ul className="flex flex-col gap-md">
        {headlineSession && (
          <li className="flex gap-sm">
            <CalendarDays aria-hidden size={20} strokeWidth={1.75} className="mt-xs shrink-0 text-ink-subtle" />
            <div className="flex min-w-0 flex-col">
              <span className="sr-only">{t("timeLabel")}</span>
              <span className="text-body-md text-ink">{formatDateTime(headlineSession.startsAt)}</span>
              {moreSessions > 0 && (
                <span className="text-body-sm text-ink-subtle">{t("moreSessions", { count: moreSessions })}</span>
              )}
            </div>
          </li>
        )}
        <li className="flex gap-sm">
          <MapPin aria-hidden size={20} strokeWidth={1.75} className="mt-xs shrink-0 text-ink-subtle" />
          <div className="flex min-w-0 flex-col">
            <span className="sr-only">{t("venueLabel")}</span>
            <span className="text-body-md break-words text-ink">
              {event.venue.name} · {event.venue.cityName}
            </span>
            <span className="text-body-sm break-words text-ink-subtle">{event.venue.address}</span>
          </div>
        </li>
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-md">
        {priceState && <EventPrice event={{ minPrice: fromPrice, saleState: priceState }} />}
        <ShareEventButton title={event.name} />
      </div>
    </header>
  );
}
