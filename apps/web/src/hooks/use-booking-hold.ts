"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { fetchReservation, releaseReservation } from "@/services/booking-service";
import { useBookingStore } from "@/stores/booking-store";
import type { Reservation } from "@/types/booking";
import { toLocalDeadline, useIsPast } from "./use-deadline";
import { QUERY_KEYS } from "./query-keys";

export type BookingHoldState =
  /** No hold of this tab for the session. */
  | { kind: "none" }
  | { kind: "active"; reservation: Reservation; deadline: number }
  /** The countdown reached zero; the gateway released the tickets. */
  | { kind: "expired"; reservation: Reservation }
  /** The gateway no longer knows the hold (released in another tab, or expired while away). */
  | { kind: "released"; reservation: Reservation };

export interface BookingHold {
  state: BookingHoldState;
  /** Releases the hold at once ("Hủy giữ chỗ"); resolves to false when the gateway refused. */
  release: () => Promise<boolean>;
  isReleasing: boolean;
  releaseFailed: boolean;
  /** Forgets an expired or released hold so the buyer can choose again. */
  forget: () => void;
}

/**
 * Hold of this tab for one session, shared by steps 1 to 3. After a reload the stored hold is
 * checked with the gateway, which also resyncs the countdown to the gateway clock.
 * @param sessionId `event_sessions` id from the URL
 */
export function useBookingHold(sessionId: string): BookingHold {
  const queryClient = useQueryClient();
  const stored = useBookingStore((state) => state.reservation);
  const reservation = stored?.sessionId === sessionId ? stored : null;
  const deadline = reservation ? toLocalDeadline(reservation.expiresAt, reservation.clockOffsetMs) : null;
  const isExpired = useIsPast(deadline);

  const check = useQuery({
    queryKey: QUERY_KEYS.reservation(reservation?.id ?? ""),
    queryFn: async ({ signal }) => {
      const fresh = await fetchReservation({ reservationId: reservation?.id ?? "", signal });
      const store = useBookingStore.getState();
      if (store.reservation?.id === fresh.id) store.setReservation(fresh);
      return fresh;
    },
    enabled: reservation !== null && !isExpired,
    retry: (failureCount, error) =>
      !(isApiError(error) && error.code === API_ERROR_CODES.reservationNotFound) && failureCount < 2,
  });
  const isReleased =
    isApiError(check.error) && check.error.code === API_ERROR_CODES.reservationNotFound;

  const releaseMutation = useMutation({
    mutationFn: (reservationId: string) => releaseReservation(reservationId),
    onSuccess: () => {
      useBookingStore.getState().setReservation(null);
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.booking });
    },
  });

  let state: BookingHoldState = { kind: "none" };
  if (reservation && deadline !== null) {
    if (isExpired) state = { kind: "expired", reservation };
    else if (isReleased) state = { kind: "released", reservation };
    else state = { kind: "active", reservation, deadline };
  }

  return {
    state,
    release: async () => {
      if (!reservation || releaseMutation.isPending) return false;
      try {
        await releaseMutation.mutateAsync(reservation.id);
        return true;
      } catch {
        // `releaseFailed` carries the failure to the dialog, which offers a retry.
        return false;
      }
    },
    isReleasing: releaseMutation.isPending,
    releaseFailed: releaseMutation.isError,
    forget: () => {
      useBookingStore.getState().setReservation(null);
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.booking });
    },
  };
}
