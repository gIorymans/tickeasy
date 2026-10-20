"use client";

import { useQueries } from "@tanstack/react-query";
import { BOOKING_SEAT_POLL_MS } from "@/config/api";
import { fetchZoneSeats } from "@/services/booking-service";
import { useBookingStore } from "@/stores/booking-store";
import type { Seat } from "@/types/booking";
import { QUERY_KEYS } from "./query-keys";

export interface ZoneSeatsState {
  zoneId: string;
  seats: Seat[] | null;
  isError: boolean;
  isFetching: boolean;
  refetch: () => void;
}

/**
 * Seats of the given zones, refreshed every `BOOKING_SEAT_POLL_MS` so seats other buyers just
 * held turn grey (booking-reservation-business 2.2). Each refresh also drops picked seats that
 * were taken meanwhile; the store records their labels for the notice under the map.
 * @param zoneIds the open zone plus every zone with a picked seat (for the orphan seat check)
 * @param isPolling false while a hold exists or the page cannot sell, to stop the refresh
 */
export function useZoneSeats(sessionId: string, zoneIds: readonly string[], isPolling: boolean): ZoneSeatsState[] {
  return useQueries({
    queries: zoneIds.map((zoneId) => ({
      queryKey: QUERY_KEYS.zoneSeats(sessionId, zoneId),
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const seats = await fetchZoneSeats({ sessionId, zoneId, signal });
        useBookingStore.getState().dropTakenSeats(sessionId, seats);
        return seats;
      },
      refetchInterval: isPolling ? BOOKING_SEAT_POLL_MS : false,
    })),
    combine: (results) =>
      results.map((result, index) => ({
        zoneId: zoneIds[index] ?? "",
        seats: result.data ?? null,
        isError: result.isError && !result.data,
        isFetching: result.isFetching,
        refetch: () => void result.refetch(),
      })),
  });
}
