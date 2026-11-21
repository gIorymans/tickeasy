"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";
import { ORDERS_REFRESH_MS } from "@/config/orders";
import {
  fetchBuyerOrder,
  fetchBuyerOrders,
  resendOrderTickets,
} from "@/services/order-service";
import type { OrderFilter } from "@/types/order";

function subscribeClock(listener: () => void) {
  const timer = window.setInterval(listener, 1_000);
  return () => window.clearInterval(timer);
}

function useOrderClock(offset: number) {
  const snapshot = useCallback(
    () => Math.floor((Date.now() + offset) / 1_000) * 1_000,
    [offset],
  );
  return useSyncExternalStore(subscribeClock, snapshot, () => null);
}

/** History is refetched while visible so payment and refund updates remain current. */
export function useBuyerOrders(filter: OrderFilter, page: number) {
  return useQuery({
    queryKey: ["buyer-orders", "list", filter, page],
    queryFn: ({ signal }) => fetchBuyerOrders(filter, page, signal),
    refetchInterval: ORDERS_REFRESH_MS,
    networkMode: "always",
    retry: false,
  });
}

/** Detail clock uses gateway time; an expired transaction is never offered for resumption. */
export function useBuyerOrder(orderId: string) {
  const query = useQuery({
    queryKey: ["buyer-orders", "detail", orderId],
    queryFn: ({ signal }) => fetchBuyerOrder(orderId, signal),
    refetchInterval: ORDERS_REFRESH_MS,
    networkMode: "always",
    retry: false,
  });
  const offset = query.data?.clockOffsetMs ?? 0;
  const now = useOrderClock(offset);
  const order = query.data?.data;
  const paymentExpires = order?.payment?.expires_at;
  const orderExpires = order?.expires_at;
  // The order itself still waits for payment, whether or not a payment link is known.
  const isPaymentOpen = Boolean(
    order?.status === "PENDING_PAYMENT" &&
    orderExpires &&
    now !== null &&
    Date.parse(orderExpires) > now,
  );
  const canContinuePayment = Boolean(
    order?.status === "PENDING_PAYMENT" &&
    order.payment?.pay_url &&
    paymentExpires &&
    orderExpires &&
    now !== null &&
    Date.parse(paymentExpires) > now &&
    Date.parse(orderExpires) > now,
  );
  const isPaymentStillValid = () =>
    Boolean(
      order?.status === "PENDING_PAYMENT" &&
      paymentExpires &&
      orderExpires &&
      Date.parse(paymentExpires) > Date.now() + offset &&
      Date.parse(orderExpires) > Date.now() + offset,
    );
  return { query, order, canContinuePayment, isPaymentOpen, isPaymentStillValid };
}

/** Email delivery exposes inline feedback and locks repeat submissions while pending/cooling down. */
export function useResendOrderTickets(orderId: string) {
  const mutation = useMutation({
    mutationFn: () => resendOrderTickets(orderId),
  });
  const now = useOrderClock(0);
  const coolingDown = Boolean(
    mutation.data &&
    now !== null &&
    Date.parse(mutation.data.next_allowed_at) > now,
  );
  return { ...mutation, coolingDown };
}
