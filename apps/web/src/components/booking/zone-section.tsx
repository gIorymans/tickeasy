"use client";

import { useTranslations } from "next-intl";
import { InlineError } from "@/components/feedback/inline-error";
import { Button } from "@/components/ui/button";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import type { ZoneSeatsState } from "@/hooks/use-zone-seats";
import type { BookingClassOption } from "@/lib/booking/ticket-selection";
import type { Seat, SeatZone } from "@/types/booking";
import { ZoneSwatch } from "./seat-legend";
import { SeatMap as SeatGrid } from "./seat-map";
import { SeatTable } from "./seat-table";

export interface ZoneEntry {
  zone: SeatZone;
  option: BookingClassOption | null;
  /** True when the zone's seats are shown: seated, its class can be bought and seats are left. */
  showSeats: boolean;
  /** Text shown instead of the availability when the zone's class cannot be bought. */
  closedText: string | null;
}

/** Anchor of a zone's block, so "choose seats" in the ticket class list can scroll to it. */
export const zoneSectionId = (sectionId: string, zoneId: string) => `${sectionId}-zone-${zoneId}`;

interface ZoneSectionProps {
  id: string;
  entry: ZoneEntry;
  seats: ZoneSeatsState | null;
  mode: "map" | "list";
  selectedIds: ReadonlySet<string>;
  orphanIds: ReadonlySet<string>;
  onToggleSeat: (seat: Seat) => void;
  isLocked: boolean;
}

/**
 * One zone of the venue: its colour, class, price and availability, then its seats right below, so
 * a buyer picks seats in every zone without opening them one by one. A zone that cannot be bought
 * keeps only the heading and the reason.
 */
export function ZoneSection({ id, entry, seats, mode, selectedIds, orphanIds, onToggleSeat, isLocked }: ZoneSectionProps) {
  const t = useTranslations("Booking.seats");
  const tBooking = useTranslations("Booking");
  const { formatPrice } = useEventFormatters();
  const { zone, option, closedText, showSeats } = entry;
  const availability =
    closedText ?? (zone.type === "SEATED" ? t("zoneSeatsLeft", { count: zone.availableCount }) : t("zoneTicketsLeft", { count: zone.availableCount }));

  let body = null;
  if (showSeats) {
    if (seats?.seats) {
      body =
        mode === "map" ? (
          <SeatGrid zone={zone} seats={seats.seats} selectedIds={selectedIds} orphanIds={orphanIds} onToggleSeat={onToggleSeat} isLocked={isLocked} />
        ) : (
          <SeatTable zone={zone} seats={seats.seats} price={option?.offer.currentPrice ?? 0} selectedIds={selectedIds} orphanIds={orphanIds} onToggleSeat={onToggleSeat} isLocked={isLocked} />
        );
    } else if (seats?.isError) {
      body = (
        <InlineError
          message={t("loadError")}
          action={
            <Button variant="secondary" size="compact" onClick={seats.refetch} disabled={seats.isFetching}>
              {seats.isFetching ? tBooking("retrying") : tBooking("retry")}
            </Button>
          }
        />
      );
    } else {
      body = (
        <div role="status" className="h-[min(40vh,20rem)] rounded-sm bg-border">
          <span className="sr-only">{t("loading")}</span>
        </div>
      );
    }
  }

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="flex scroll-mt-[calc(var(--spacing-4xl)+var(--spacing-lg))] flex-col gap-md">
      <div className="flex items-center gap-md bg-surface p-lg">
        <ZoneSwatch color={zone.color} />
        <div className="flex min-w-0 flex-1 flex-col gap-xs">
          <h3 id={`${id}-title`} className="text-label-lg break-words text-ink">
            {zone.name}
            {option && <span className="text-body-sm text-ink-subtle"> · {option.offer.ticketClass.name}</span>}
          </h3>
          <p className="text-body-sm text-ink-muted">
            {option && <span className="text-price-md text-ink">{formatPrice(option.offer.currentPrice)}</span>}
            {option && " · "}
            {availability}
          </p>
          {zone.type === "GA" && <p className="text-body-sm text-ink-subtle">{t("gaZoneHint")}</p>}
        </div>
      </div>
      {body}
    </section>
  );
}
