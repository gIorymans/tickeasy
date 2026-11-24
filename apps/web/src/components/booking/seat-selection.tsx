"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { FilterChip } from "@/components/ui/filter-chip";
import type { SummaryLine } from "@/lib/booking/ticket-selection";
import type { ZoneSeatsState } from "@/hooks/use-zone-seats";
import type { Seat } from "@/types/booking";
import { SeatLegend } from "./seat-legend";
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
 * Seat picking (TASKS 07, item 3): mode switch (map or list), the legend above the seats, the seats
 * of every zone one after another (no zone has to be opened first), the orphan seat and live update
 * messages right under them, and the seats picked so far.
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
  const [mode, setMode] = useState<SeatMode>("map");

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

      <div className="flex flex-col gap-xl">
        {zoneEntries.map((entry) => (
          <ZoneSection
            key={entry.zone.id}
            id={zoneSectionId(SEAT_SECTION_ID, entry.zone.id)}
            entry={entry}
            seats={zoneSeats.find((state) => state.zoneId === entry.zone.id) ?? null}
            mode={mode}
            selectedIds={selectedIds}
            orphanIds={orphanIds}
            onToggleSeat={onToggleSeat}
            isLocked={isLocked}
          />
        ))}
      </div>

      {/* Right under the map (DESIGN.md seat map): orphan seats, seats taken meanwhile, limits. */}
      <div aria-live="polite" className="flex flex-col gap-sm empty:hidden">
        {orphanMessage && <p className="bg-danger-surface p-md text-body-sm text-ink">{orphanMessage}</p>}
        {notice && <p className="bg-info-surface p-md text-body-sm text-ink">{notice}</p>}
      </div>

      <SelectedSeatList lines={seatLines} onRemove={onRemoveSeat} isLocked={isLocked} />
    </section>
  );
}
