"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { InlineError } from "@/components/feedback/inline-error";
import { Button } from "@/components/ui/button";
import { FilterChip } from "@/components/ui/filter-chip";
import type { SummaryLine } from "@/lib/booking/ticket-selection";
import type { ZoneSeatsState } from "@/hooks/use-zone-seats";
import type { Seat } from "@/types/booking";
import { SeatLegend } from "./seat-legend";
import { SeatMap } from "./seat-map";
import { SelectedSeatList } from "./selected-seat-list";
import { ZoneSection, zoneSectionId, type ZoneEntry } from "./zone-section";

export const SEAT_SECTION_ID = "booking-seats";

type SeatMode = "map" | "list";

interface SeatSelectionProps {
  zoneEntries: ZoneEntry[];
  /** Live seats of every seated zone. */
  zoneSeats: ZoneSeatsState[];
  selectedIds: ReadonlySet<string>;
  orphanIds: ReadonlySet<string>;
  /** "Không thể để trống một ghế lẻ: ghế F5", or null. */
  orphanMessage: string | null;
  /** Picked seats taken by another buyer meanwhile, or the limit hit by the last tap. */
  notice: string | null;
  seatLines: SummaryLine[];
  onToggleSeat: (seat: Seat) => void;
  onRemoveSeat: (seatId: string) => void;
  isLocked: boolean;
}

/**
 * Seat picking (TASKS 07, item 3): mode switch (map or list), the legend above the seats, one map of
 * the whole venue (or a seat table per zone), the orphan seat and live update messages right under
 * them, and the seats picked so far.
 */
export function SeatSelection({
  zoneEntries,
  zoneSeats,
  selectedIds,
  orphanIds,
  orphanMessage,
  notice,
  seatLines,
  onToggleSeat,
  onRemoveSeat,
  isLocked,
}: SeatSelectionProps) {
  const t = useTranslations("Booking.seats");
  const tBooking = useTranslations("Booking");
  const [mode, setMode] = useState<SeatMode>("map");

  const isMap = mode === "map";
  const zones = useMemo(() => zoneEntries.map((entry) => entry.zone), [zoneEntries]);
  const openZoneIds = new Set(zoneEntries.filter((entry) => entry.showSeats).map((entry) => entry.zone.id));
  const seatedStates = zoneSeats.filter((state) => zones.some((zone) => zone.id === state.zoneId));
  const failed = seatedStates.filter((state) => state.isError);
  const isLoading = seatedStates.some((state) => state.seats === null && !state.isError);
  const mapSeats = useMemo(() => zoneSeats.flatMap((state) => state.seats ?? []), [zoneSeats]);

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
      </div>

      <SeatLegend zoneColor={null} />

      {!isMap && (
        <div className="flex flex-col gap-xl">
          {/* GA zones have no seats to list; their quantity is chosen in the ticket class list. */}
          {zoneEntries
            .filter((entry) => entry.zone.type === "SEATED")
            .map((entry) => (
              <ZoneSection
                key={entry.zone.id}
                id={zoneSectionId(SEAT_SECTION_ID, entry.zone.id)}
                entry={entry}
                seats={zoneSeats.find((state) => state.zoneId === entry.zone.id) ?? null}
                selectedIds={selectedIds}
                orphanIds={orphanIds}
                onToggleSeat={onToggleSeat}
                isLocked={isLocked}
              />
            ))}
        </div>
      )}

      {isMap && (
        <>
          {failed.length > 0 ? (
            <InlineError
              message={t("loadError")}
              action={
                <Button
                  variant="secondary"
                  size="compact"
                  onClick={() => failed.forEach((state) => state.refetch())}
                  disabled={failed.some((state) => state.isFetching)}
                >
                  {failed.some((state) => state.isFetching) ? tBooking("retrying") : tBooking("retry")}
                </Button>
              }
            />
          ) : isLoading ? (
            <div role="status" className="h-[min(60vh,28rem)] rounded-sm bg-border">
              <span className="sr-only">{t("loading")}</span>
            </div>
          ) : (
            <SeatMap
              zones={zones}
              seats={mapSeats}
              openZoneIds={openZoneIds}
              selectedIds={selectedIds}
              orphanIds={orphanIds}
              onToggleSeat={onToggleSeat}
              isLocked={isLocked}
            />
          )}
        </>
      )}

      {/* Right under the map (DESIGN.md seat map): orphan seats, seats taken meanwhile, limits. */}
      <div aria-live="polite" className="flex flex-col gap-sm empty:hidden">
        {orphanMessage && <p className="bg-danger-surface p-md text-body-sm text-ink">{orphanMessage}</p>}
        {notice && <p className="bg-info-surface p-md text-body-sm text-ink">{notice}</p>}
      </div>

      <SelectedSeatList lines={seatLines} onRemove={onRemoveSeat} isLocked={isLocked} />
    </section>
  );
}
