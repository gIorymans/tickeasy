"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";
import { PAYMENT_RESULT_POLL_MS, PAYMENT_RESULT_SLOW_POLL_MS } from "@/config/api";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { getSessionEndReason } from "@/lib/auth/session-end-reason";
import { isFinalPaymentResult } from "@/lib/booking/payment-result";
import { fetchPaymentOrder, paymentConfirmTimeoutMs } from "@/services/payment-service";
import { useBookingStore } from "@/stores/booking-store";
import type { PaymentOrder } from "@/types/payment";
import { useBookingStoreHydrated } from "./use-booking-store-hydrated";
import { useIsPast } from "./use-deadline";
import { QUERY_KEYS } from "./query-keys";

/** What the payment result page shows. */
export type PaymentResultView =
  | { kind: "loading" }
  /** No order with this id belongs to the account. */
  | { kind: "notFound" }
  /**
   * Waiting for MoMo's answer. `order` is null while the gateway could not be reached yet;
   * `isReconnecting` is true while the last read failed (the page keeps asking).
   */
  | { kind: "confirming"; order: PaymentOrder | null; isReconnecting: boolean }
  /** Waited past the grace period without an answer; the page still asks, more slowly. */
  | { kind: "processing"; order: PaymentOrder | null; isReconnecting: boolean }
  | { kind: "final"; order: PaymentOrder };

function stopsPolling(error: unknown): boolean {
  return (isApiError(error) && error.code === API_ERROR_CODES.orderNotFound) || getSessionEndReason(error) !== null;
}

/**
 * Payment result of one order. Whatever MoMo put in the redirect, the page asks the gateway for the
 * order every few seconds until its status is final, and never reports a failure the gateway has
 * not decided: a read that fails only shows that the page is reconnecting. After the grace period
 * it says the order is still being processed and keeps asking at a slower pace.
 * Once the result is final, the attempt is forgotten in this tab (see `settlePayment`).
 * @param orderId `orders.id` from the URL
 */
export function usePaymentResult(orderId: string): PaymentResultView {
  const locale = useLocale();
  const queryClient = useQueryClient();
  const isHydrated = useBookingStoreHydrated();
  // The wait starts when the buyer lands on the page; a reload starts it again.
  const [waitDeadline] = useState(() => Date.now() + paymentConfirmTimeoutMs(orderId));
  const isTimedOut = useIsPast(waitDeadline);

  const query = useQuery({
    queryKey: QUERY_KEYS.paymentOrder(orderId, locale),
    queryFn: ({ signal }) => fetchPaymentOrder({ orderId, locale, signal }),
    // Polling is the retry: a failed read is asked again at the next tick.
    retry: false,
    refetchInterval: (current) => {
      const data = current.state.data;
      if (data && isFinalPaymentResult(data.result)) return false;
      if (stopsPolling(current.state.error)) return false;
      return isTimedOut ? PAYMENT_RESULT_SLOW_POLL_MS : PAYMENT_RESULT_POLL_MS;
    },
  });

  const order = query.data;
  useEffect(() => {
    if (!isHydrated || !order || !isFinalPaymentResult(order.result)) return;
    const { result } = order;
    useBookingStore.getState().settlePayment(order.sessionId, {
      hold: result.kind === "failed" ? result.hold : null,
      keepSelection: result.kind === "failed",
    });
    // Inventory and holds of the session changed: step 1 reads them again.
    void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.booking });
    // A paid order adds tickets to "Vé của tôi" and changes the order history.
    if (result.kind === "paid") {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.myTickets });
      void queryClient.invalidateQueries({ queryKey: ["buyer-orders"] });
    }
  }, [isHydrated, order, queryClient]);

  if (!order) {
    if (isApiError(query.error) && query.error.code === API_ERROR_CODES.orderNotFound) return { kind: "notFound" };
    if (query.isPending) return { kind: "loading" };
  }
  if (order && isFinalPaymentResult(order.result)) return { kind: "final", order };
  return { kind: isTimedOut ? "processing" : "confirming", order: order ?? null, isReconnecting: query.isError };
}

/**
 * Leaves a failed payment to choose tickets again: a hold this tab still remembers for the session
 * (e.g. one that ran out while the result was on screen) is forgotten first, so step 1 opens clean
 * instead of reporting the ended hold a second time.
 */
export function useForgetSessionHold(): (sessionId: string) => void {
  const queryClient = useQueryClient();
  return (sessionId: string) => {
    const store = useBookingStore.getState();
    if (store.reservation?.sessionId === sessionId) store.setReservation(null);
    void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.booking });
  };
}
