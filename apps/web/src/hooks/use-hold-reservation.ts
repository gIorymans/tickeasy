"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { bookingDetailsPath, waitingRoomPath } from "@/config/routes";
import { useRouter } from "@/i18n/navigation";
import { API_ERROR_CODES, isApiError, type ApiError } from "@/lib/api/api-error";
import { getSessionEndReason } from "@/lib/auth/session-end-reason";
import type { TicketSelection } from "@/lib/booking/ticket-selection";
import { createReservation } from "@/services/booking-service";
import { useBookingStore } from "@/stores/booking-store";
import type {
  AccountLimitDetailDto,
  SeatUnavailableDetailDto,
  SessionBooking,
  SoldOutDetailDto,
} from "@/types/booking";
import { QUERY_KEYS } from "./query-keys";

/** Why the gateway refused the hold, with what the buyer needs to fix it. */
export type HoldFailure =
  | { kind: "seatTaken"; labels: string[] }
  | { kind: "soldOut"; className: string; remaining: number }
  | { kind: "accountLimit"; max: number; purchased: number }
  | { kind: "salePaused" }
  | { kind: "orphanSeat" }
  | { kind: "activeReservation" }
  | { kind: "network" }
  | { kind: "unknown" };

function firstDetail<T>(error: ApiError, isValid: (value: Partial<T>) => boolean): T | null {
  const [detail] = error.details;
  return typeof detail === "object" && detail !== null && isValid(detail as Partial<T>) ? (detail as T) : null;
}

export interface HoldReservation {
  hold: () => void;
  isHolding: boolean;
  failure: HoldFailure | null;
  dismissFailure: () => void;
}

/**
 * "Giữ chỗ và tiếp tục": sends the selection, starts the 10-minute countdown and opens step 2.
 * Refusals update the selection so the buyer can retry at once: a taken seat is dropped, a sold
 * out class is removed, and the booking context and seats are refreshed.
 * @param booking context of the session, for class names in the messages
 * @param selection current selection of the session
 */
export function useHoldReservation(booking: SessionBooking, selection: TicketSelection): HoldReservation {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [failure, setFailure] = useState<HoldFailure | null>(null);
  const sessionId = booking.session.id;

  const refreshBooking = () => void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.booking });

  const toFailure = (error: unknown): HoldFailure => {
    if (!isApiError(error)) return { kind: "unknown" };
    const store = useBookingStore.getState();
    switch (error.code) {
      case API_ERROR_CODES.seatUnavailable: {
        const detail = firstDetail<SeatUnavailableDetailDto>(error, (value) => typeof value.seat_id === "string");
        const seat = selection.seats.find((item) => item.id === detail?.seat_id);
        if (seat) store.removeSeats(sessionId, [seat.id]);
        return { kind: "seatTaken", labels: [seat?.label ?? detail?.seat_label ?? ""].filter(Boolean) };
      }
      case API_ERROR_CODES.ticketsSoldOut: {
        const detail = firstDetail<SoldOutDetailDto>(error, (value) => typeof value.ticket_class_id === "string");
        const ticketClass = booking.ticketClasses.find((item) => item.id === detail?.ticket_class_id);
        const remaining = detail?.remaining_quantity ?? 0;
        if (ticketClass && remaining === 0) store.removeClass(sessionId, ticketClass.id);
        else if (ticketClass && ticketClass.seatType === "GA") store.setQuantity(sessionId, ticketClass.id, remaining);
        return { kind: "soldOut", className: ticketClass?.name ?? "", remaining };
      }
      case API_ERROR_CODES.accountLimitExceeded: {
        const detail = firstDetail<AccountLimitDetailDto>(
          error,
          (value) => typeof value.max_tickets_per_account === "number",
        );
        return {
          kind: "accountLimit",
          max: detail?.max_tickets_per_account ?? booking.event.maxTicketsPerAccount,
          purchased: detail?.purchased_ticket_count ?? booking.purchasedTicketCount,
        };
      }
      case API_ERROR_CODES.salePaused:
        return { kind: "salePaused" };
      case API_ERROR_CODES.orphanSeat:
        return { kind: "orphanSeat" };
      case API_ERROR_CODES.activeReservationExists:
        return { kind: "activeReservation" };
      case API_ERROR_CODES.network:
        return { kind: "network" };
      default:
        return { kind: "unknown" };
    }
  };

  const mutation = useMutation({
    mutationFn: () =>
      createReservation({
        session_id: sessionId,
        seat_ids: selection.seats.map((seat) => seat.id),
        ga_items: Object.entries(selection.quantities)
          .filter(([, quantity]) => quantity > 0)
          .map(([ticketClassId, quantity]) => ({ ticket_class_id: ticketClassId, quantity })),
      }),
    onSuccess: (reservation) => {
      useBookingStore.getState().setReservation(reservation);
      refreshBooking();
      router.push(bookingDetailsPath(sessionId));
    },
    onError: (error) => {
      // An ended session is handled globally (sign-in with the reason); nothing to show here.
      if (getSessionEndReason(error)) return;
      // The waiting room switched on under load; the selection is kept for the return to step 1.
      if (isApiError(error) && error.code === API_ERROR_CODES.admissionRequired) {
        router.replace(waitingRoomPath(sessionId));
        return;
      }
      setFailure(toFailure(error));
      refreshBooking();
    },
  });

  // With cacheComponents step 1 stays mounted (hidden) while steps 2 and 3 show; forget the
  // finished hold when the page is hidden, so Back to step 1 does not show "Đang giữ chỗ...".
  const { reset } = mutation;
  useEffect(() => () => {
    reset();
    setFailure(null);
  }, [reset]);

  return {
    hold: () => {
      // The button is disabled while holding; this also stops a double tap that lands first.
      if (mutation.isPending) return;
      setFailure(null);
      mutation.mutate();
    },
    // Stays true after success until step 2 replaces this page.
    isHolding: mutation.isPending || mutation.isSuccess,
    failure,
    dismissFailure: () => setFailure(null),
  };
}
