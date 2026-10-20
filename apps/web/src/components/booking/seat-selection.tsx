"use client";

import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { InlineError } from "@/components/feedback/inline-error";
import { Button } from "@/components/ui/button";
import { FilterChip } from "@/components/ui/filter-chip";
import { BOOKING_SEAT_POLL_MS } from "@/config/api";
import type { SummaryLine } from "@/lib/booking/ticket-selection";
import type { ZoneSeatsState } from "@/hooks/use-zone-seats";
import type { Seat, SeatMap, SeatZone } from "@/types/booking";
import { SeatLegend } from "./seat-legend";
import { SeatMap as SeatGrid } from "./seat-map";
import { SeatTable } from "./seat-table";
import { SelectedSeatList } from "./selected-seat-list";
import { ZoneOverview, type ZoneEntry } from "./zone-overview";

export const SEAT_SECTION_ID = "booking-seats";

type SeatMode = "map" | "list";

interface SeatSelectionProps {
  seatMap: SeatMap;
  zoneEntries: ZoneEntry[];
  openZone: SeatZone | null;
  openZoneSeats: ZoneSeatsState | null;
  /** Current price of the open zone's class. */
  openZonePrice: number;
  selectedIds: ReadonlySet<string>;
  orphanIds: ReadonlySet<string>;
  /** "Không thể để trống một ghế lẻ: ghế F5", or null. */
  orphanMessage: string | null;
  /** Picked seats taken by another buyer meanwhile, or the limit hit by the last tap. */
  notice: string | null;
  seatLines: SummaryLine[];
  onOpenZone: (zoneId: string) => void;
  onCloseZone: () => void;
  onToggleSeat: (seat: Seat) => void;
  onRemoveSeat: (seatId: string) => void;
  isLocked: boolean;
}

/**
 * Seat picking (TASKS 07, item 3): mode switch (map or list), the legend above the map, the zone
 * overview, the seat grid of the open zone, the orphan seat and live update messages right under
 * the map, and the seats picked so far.
 */
export function SeatSelection({
  seatMap,
  zoneEntries,
  openZone,
  openZoneSeats,
  openZonePrice,
  selectedIds,
  orphanIds,
  orphanMessage,
  notice,
  seatLines,
  onOpenZone,
  onCloseZone,
  onToggleSeat,
  onRemoveSeat,
  isLocked,
}: SeatSelectionProps) {
  const t = useTranslations("Booking.seats");
  const tBooking = useTranslations("Booking");
  const [mode, setMode] = useState<SeatMode>("map");

  let body;
  if (!openZone) {
    body = <ZoneOverview seatMap={seatMap} entries={zoneEntries} showMap={mode === "map"} onOpenZone={onOpenZone} />;
  } else if (!openZoneSeats?.seats) {
    body = openZoneSeats?.isError ? (
      <InlineError
        message={t("loadError")}
        action={
          <Button variant="secondary" size="compact" onClick={openZoneSeats.refetch} disabled={openZoneSeats.isFetching}>
            {openZoneSeats.isFetching ? tBooking("retrying") : tBooking("retry")}
          </Button>
        }
      />
    ) : (
      <div role="status" className="h-[min(60vh,28rem)] rounded-sm bg-border">
        <span className="sr-only">{t("loading")}</span>
      </div>
    );
  } else if (mode === "map") {
    body = (
      <SeatGrid
        zone={openZone}
        seats={openZoneSeats.seats}
        selectedIds={selectedIds}
        orphanIds={orphanIds}
        onToggleSeat={onToggleSeat}
        isLocked={isLocked}
      />
    );
  } else {
    body = (
      <SeatTable
        zone={openZone}
        seats={openZoneSeats.seats}
        price={openZonePrice}
        selectedIds={selectedIds}
        orphanIds={orphanIds}
        onToggleSeat={onToggleSeat}
        isLocked={isLocked}
      />
    );
  }

  return (
    <section id={SEAT_SECTION_ID} aria-labelledby={`${SEAT_SECTION_ID}-heading`} className="flex scroll-mt-[calc(var(--spacing-4xl)+var(--spacing-lg))] flex-col gap-lg">
      <div className="flex flex-col gap-sm">
        <h2 id={`${SEAT_SECTION_ID}-heading`} className="text-headline-sm text-ink">
          {t("heading")}
        </h2>
        <div role="group" aria-label={t("modeLabel")} className="flex flex-wrap gap-sm">
          <FilterChip isSelected={mode === "map"} onClick={() => setMode("map")}>
            {t("modeMap")}
          </FilterChip>
          <FilterChip isSelected={mode === "list"} onClick={() => setMode("list")}>
            {t("modeList")}
          </FilterChip>
        </div>
        <p className="text-body-sm text-ink-subtle">{t("listHint")}</p>
      </div>

      <SeatLegend zoneColor={openZone?.color ?? null} />

      {openZone && (
        <div className="flex flex-wrap items-center justify-between gap-sm">
          <h3 className="text-label-lg text-ink">{t("zoneHeading", { name: openZone.name })}</h3>
          <Button variant="tertiary" onClick={onCloseZone} className="-mr-sm gap-xs">
            <ArrowLeft aria-hidden size={20} strokeWidth={1.75} />
            {t("allZones")}
          </Button>
        </div>
      )}

      {body}

      {/* Right under the map (DESIGN.md seat map): orphan seats, seats taken meanwhile, limits. */}
      <div aria-live="polite" className="flex flex-col gap-sm empty:hidden">
        {orphanMessage && <p className="bg-danger-surface p-md text-body-sm text-ink">{orphanMessage}</p>}
        {notice && <p className="bg-info-surface p-md text-body-sm text-ink">{notice}</p>}
      </div>
      {openZone && (
        <p className="text-body-sm text-ink-subtle">{t("autoRefresh", { seconds: BOOKING_SEAT_POLL_MS / 1_000 })}</p>
      )}

      <SelectedSeatList lines={seatLines} onRemove={onRemoveSeat} isLocked={isLocked} />
    </section>
  );
}
