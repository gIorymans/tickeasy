"use client";

import { Navigation } from "lucide-react";
import { useTranslations } from "next-intl";
import { VenueMap } from "@/components/maps/venue-map";
import { buttonVariants } from "@/components/ui/button-variants";
import { useTicketFormatters } from "@/hooks/use-ticket-formatters";
import { CheckinCountdownTag } from "./checkin-countdown-tag";
import { directionsUrl } from "@/lib/maps/directions";
import type { TicketDetail } from "@/types/ticket";

/**
 * "Vào cổng": check-in opening and closing times of the session, the organizer's gate guidance
 * (an `info` block: guidance from the organizer, DESIGN.md Colors) and directions to the venue.
 */
export function EntryGuideSection({ detail, now }: { detail: TicketDetail; now: number }) {
  const t = useTranslations("TicketDetail.entry");
  const { timeAndDay } = useTicketFormatters();
  const { checkinOpensAt, checkinClosesAt, entryInstructions, venueLocation } = detail;

  return (
    <section aria-labelledby="ticket-entry-heading" className="flex flex-col gap-md">
      <h2 id="ticket-entry-heading" className="text-headline-md text-ink">
        {t("heading")}
      </h2>
      <div className="-mx-margin-mobile flex flex-col gap-lg bg-surface p-lg md:mx-0 md:p-xl">
        {(checkinOpensAt || checkinClosesAt) && (
          <div className="flex items-start justify-between gap-md">
            <ul className="flex flex-col gap-xs">
              {checkinOpensAt && <li className="text-label-lg text-ink">{t("checkinOpens", timeAndDay(checkinOpensAt))}</li>}
              {checkinClosesAt && (
                <li className="text-body-sm text-ink-muted">{t("checkinCloses", timeAndDay(checkinClosesAt))}</li>
              )}
            </ul>
            {checkinOpensAt && (
              <CheckinCountdownTag now={now} opensAt={checkinOpensAt} closesAt={checkinClosesAt ?? null} />
            )}
          </div>
        )}
        {entryInstructions ? (
          <div className="flex max-w-reading-max flex-col gap-xs bg-info-surface p-lg">
            <h3 className="text-label-md text-ink">{t("instructionsHeading")}</h3>
            <p className="text-body-sm break-words whitespace-pre-line text-ink">{entryInstructions}</p>
          </div>
        ) : (
          <p className="text-body-sm text-ink-muted">{t("noInstructions")}</p>
        )}
        {venueLocation && (
          <VenueMap
            latitude={venueLocation.latitude}
            longitude={venueLocation.longitude}
            venueName={detail.group.event.venueName}
          />
        )}
        {venueLocation && (
          <div>
            <a
              href={directionsUrl(venueLocation.latitude, venueLocation.longitude)}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "secondary" })}
            >
              <Navigation aria-hidden size={20} strokeWidth={1.75} />
              {t("directions")}
              <span className="sr-only"> {t("newTab")}</span>
            </a>
          </div>
        )}
      </div>
    </section>
  );
}
