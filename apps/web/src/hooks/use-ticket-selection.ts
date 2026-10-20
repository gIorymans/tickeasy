"use client";

import { useMemo, useState } from "react";
import { findOrphanSeats } from "@/lib/booking/orphan-seats";
import { summarizeSelection, type BookingClassOption } from "@/lib/booking/ticket-selection";
import { selectDraft, useBookingStore } from "@/stores/booking-store";
import type { Seat, SessionBooking } from "@/types/booking";
import { useZoneSeats } from "./use-zone-seats";

/**
 * Selection state of booking step 1: GA quantities and picked seats (kept in the booking store so
 * a reload keeps them), the open zone, live seat data, the orphan seat check and the summary.
 * @param booking context of the session
 * @param now reference instant for sale windows and early-bird prices (gateway clock)
 * @param isPolling false while seats must not refresh (a hold exists, or the page is busy)
 */
export function useTicketSelection(booking: SessionBooking, now: number, isPolling: boolean) {
  const sessionId = booking.session.id;
  const selection = useBookingStore(selectDraft(sessionId));
  const takenSeatLabels = useBookingStore((state) => state.takenSeatLabels);
  const [openZoneId, setOpenZoneId] = useState<string | null>(null);
  /** Class whose limit the last seat tap ran into. */
  const [limitClassId, setLimitClassId] = useState<string | null>(null);

  const zoneIds = useMemo(() => {
    const ids = new Set(selection.seats.map((seat) => seat.zoneId));
    if (openZoneId) ids.add(openZoneId);
    return [...ids].sort();
  }, [selection.seats, openZoneId]);
  const zoneSeats = useZoneSeats(sessionId, zoneIds, isPolling);

  const selectedIds = useMemo(() => new Set(selection.seats.map((seat) => seat.id)), [selection.seats]);
  const orphans = useMemo(
    () => findOrphanSeats(zoneSeats.flatMap((zone) => zone.seats ?? []), selectedIds),
    [zoneSeats, selectedIds],
  );
  const orphanIds = useMemo(() => new Set(orphans.map((seat) => seat.id)), [orphans]);
  const summary = useMemo(
    () => summarizeSelection(booking, selection, orphans, now),
    [booking, selection, orphans, now],
  );

  const optionOfZone = (zoneId: string): BookingClassOption | null => {
    const classId = booking.seatMap?.zones.find((zone) => zone.id === zoneId)?.ticketClassId;
    return summary.options.find((option) => option.offer.ticketClass.id === classId) ?? null;
  };

  const store = useBookingStore.getState;

  const clearNotices = () => {
    setLimitClassId(null);
    if (takenSeatLabels.length > 0) store().clearTakenSeats();
  };

  return {
    selection,
    summary,
    orphans,
    orphanIds,
    selectedIds,
    takenSeatLabels,
    limitOption: summary.options.find((option) => option.offer.ticketClass.id === limitClassId) ?? null,
    openZoneId,
    openZoneSeats: zoneSeats.find((zone) => zone.zoneId === openZoneId) ?? null,
    optionOfZone,
    openZone: (zoneId: string) => {
      clearNotices();
      setOpenZoneId(zoneId);
    },
    closeZone: () => {
      clearNotices();
      setOpenZoneId(null);
    },
    setQuantity: (ticketClassId: string, quantity: number) => {
      clearNotices();
      store().setQuantity(sessionId, ticketClassId, Math.max(0, quantity));
    },
    /** Picks or unpicks a seat; a pick past a limit is refused and explained under the map. */
    toggleSeat: (seat: Seat) => {
      clearNotices();
      const option = optionOfZone(seat.zoneId);
      if (!option) return;
      if (!selectedIds.has(seat.id) && option.limit !== null) {
        setLimitClassId(option.offer.ticketClass.id);
        return;
      }
      store().toggleSeat(sessionId, {
        id: seat.id,
        label: seat.label,
        row: seat.row,
        zoneId: seat.zoneId,
        ticketClassId: option.offer.ticketClass.id,
      });
    },
    removeSeat: (seatId: string) => {
      clearNotices();
      store().removeSeats(sessionId, [seatId]);
    },
  };
}

export type TicketSelectionState = ReturnType<typeof useTicketSelection>;
