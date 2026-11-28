import { MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import { DateStub } from "@/components/events/date-stub";
import { SaleStateTag } from "@/components/events/sale-state-tag";
import { buttonVariants } from "@/components/ui/button-variants";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import type { PurchaseBlock, SessionOption } from "@/lib/events/event-detail-state";
import type { EventSaleState } from "@/types/catalog";
import type { EventDetail } from "@/types/event-detail";
import { EventStatusNotice } from "./event-status-notice";
import { ORGANIZER_SECTION_ID, SESSIONS_SECTION_ID } from "./section-ids";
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

/** "Từ 350.000 ₫" at `price-lg`, or the sale state tag when the event cannot be bought. */
function OverviewPrice({ state, fromPrice }: { state: EventSaleState; fromPrice: number }) {
  const tEvents = useTranslations("Events");
  const { formatPrice } = useEventFormatters();
  if (state !== "ON_SALE") return <SaleStateTag state={state} />;
  return <p className="text-price-lg text-ink">{tEvents("priceFrom", { price: formatPrice(fromPrice) })}</p>;
}

/**
 * Name with the organizer right next to it, the status notice, then the yellow date stub of
 * the nearest session beside time and venue, as on the schedule rows, and the starting price.
 * Nothing here is drawn on the banner (DESIGN.md Imagery).
 */
export function EventOverview({ event, sessions, purchaseBlock, fromPrice }: EventOverviewProps) {
  const t = useTranslations("EventDetail");
  const { describeDate, formatDateTime } = useEventFormatters();
  const headlineSession = pickHeadlineSession(event, sessions);
  const moreSessions = Math.max(sessions.length - 1, 0);
  const priceState = toPriceState(purchaseBlock);

  return (
    <header className="flex flex-col gap-xl">
      <div className="flex flex-col gap-xs">
        <h1 className="text-headline-md break-words text-ink lg:text-headline-lg">{event.name}</h1>
        {event.organizer && (
          <p className="text-body-md text-ink-subtle">
            {t.rich("organizerBy", {
              name: event.organizer.name,
              link: (chunks) => (
                <a href={`#${ORGANIZER_SECTION_ID}`} className="text-ink underline underline-offset-4">
                  {chunks}
                </a>
              ),
            })}
          </p>
        )}
      </div>

      <EventStatusNotice block={purchaseBlock} cancellationNotice={event.cancellationNotice} />

      <div className="flex gap-lg">
        {headlineSession && (
          <div className="shrink-0">
            {/* The session count is in the "Xem cả N suất diễn" link beside it. */}
            <DateStub date={describeDate(headlineSession.startsAt)} extraSessionCount={0} />
          </div>
        )}
        <ul className="flex min-w-0 flex-col gap-md">
          {headlineSession && (
            <li className="flex flex-col items-start">
              <span className="sr-only">{t("timeLabel")}</span>
              <span className="text-stub-meta text-ink">{formatDateTime(headlineSession.startsAt)}</span>
              {moreSessions > 0 && (
                <a
                  href={`#${SESSIONS_SECTION_ID}`}
                  className={buttonVariants({ variant: "tertiary", className: "-ml-sm" })}
                >
                  {t("viewAllSessions", { count: sessions.length })}
                </a>
              )}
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
      </div>

      <div className="flex flex-wrap items-center justify-between gap-md border-t border-border pt-lg">
        {priceState && <OverviewPrice state={priceState} fromPrice={fromPrice} />}
        <ShareEventButton
          title={event.name}
          bannerUrl={event.bannerUrl}
          venueLine={`${event.venue.name} · ${event.venue.cityName}`}
          headlineStartsAt={headlineSession?.startsAt ?? null}
          showPrice={priceState === "ON_SALE"}
        />
      </div>
    </header>
  );
}
