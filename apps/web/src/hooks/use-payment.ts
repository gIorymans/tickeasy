"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { API_ERROR_CODES, isApiError, type ApiError } from "@/lib/api/api-error";
import { getSessionEndReason } from "@/lib/auth/session-end-reason";
import { paymentFingerprint, type PaymentRequestContent } from "@/lib/booking/payment-attempt";
import { paymentResultPath } from "@/config/routes";
import { getPathname } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import {
  createOrder,
  fetchPaymentMethods,
  IS_PAYMENT_MOCKED,
  realOrderFingerprint,
} from "@/services/payment-service";
import { useBookingStore } from "@/stores/booking-store";
import type { Checkout } from "@/types/checkout";
import type { CreatedOrder, PriceChangedDetailDto } from "@/types/payment";
import { QUERY_KEYS } from "./query-keys";
import { isTransientBookingError } from "./use-session-booking";

/** Payment methods rarely change while a buyer is on step 3. */
const PAYMENT_METHODS_STALE_MS = 5 * 60_000;
const VOUCHER_ERROR_PREFIX = "BOOKING_VOUCHER_";

/** Active payment methods, in display order. */
export function usePaymentMethods() {
  return useQuery({
    queryKey: QUERY_KEYS.paymentMethods,
    queryFn: ({ signal }) => fetchPaymentMethods(signal),
    staleTime: PAYMENT_METHODS_STALE_MS,
    retry: (failureCount, error) => isTransientBookingError(error) && failureCount < 2,
  });
}

/** Why the payment transaction was not opened, while the buyer can still pay on this page. */
export type PayFailure =
  /** The gateway prices the hold at another total and created no order; the summary now shows `current`. */
  | { kind: "priceChanged"; previous: number; current: number }
  /** The voucher stopped applying (expired, used up) and was removed from the order. */
  | { kind: "voucherInvalid"; code: string }
  /** The total is 0 ₫, which Tickeasy does not support: no order was created. */
  | { kind: "freeOrderUnsupported" }
  | { kind: "network" }
  | { kind: "unknown" };

/**
 * Where the browser goes once the order exists: the provider page (the dev fake checkout page for
 * `FAKE_PROVIDER`), or the result page itself for an order that is already paid.
 */
function handoffUrl(order: CreatedOrder, locale: AppLocale): string {
  if (order.payUrl) return order.payUrl;
  return new URL(getPathname({ href: paymentResultPath(order.orderId), locale }), window.location.origin).toString();
}

function priceChangedDetail(error: ApiError): PriceChangedDetailDto | null {
  const [detail] = error.details;
  return typeof detail === "object" && detail !== null && "payableAmount" in detail
    ? (detail as PriceChangedDetailDto)
    : null;
}

export interface PaymentAction {
  /** Creates the order and opens the provider page; ignored while a request is running or done. */
  pay: (methodCode: string) => void;
  /** True from the click until the browser leaves for the provider page. */
  isCreating: boolean;
  failure: PayFailure | null;
  dismissFailure: () => void;
}

/**
 * "Thanh toán bằng MoMo": creates the order with the total and voucher on screen and an
 * idempotency key, then hands the browser over to the provider page. Every attempt of the same
 * request (double click, retry after a network error, reload) sends the same key, so the gateway
 * never opens two transactions for it. A hold or event the gateway reports as ended replaces the
 * page through `paymentStage`; other refusals stay on the page with the reason.
 * @param checkout step 3 data of the hold, priced by the gateway
 */
export function useCreatePayment(checkout: Checkout): PaymentAction {
  const locale = useLocale() as AppLocale;
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<PayFailure | null>(null);
  // Blocks a second click fired before the pending state re-renders the button.
  const lockRef = useRef(false);
  const { reservationId } = checkout;
  const checkoutKey = QUERY_KEYS.checkout(reservationId, locale);

  const mutation = useMutation({
    mutationFn: (content: PaymentRequestContent) => {
      const idempotencyKey = useBookingStore
        .getState()
        .claimIdempotencyKey(
          reservationId,
          // The real order body is the hold and the total on screen: the same key replays the same
          // order, and a new total after `BOOKING_PRICE_CHANGED` is a new request.
          IS_PAYMENT_MOCKED ? paymentFingerprint(content) : realOrderFingerprint(content.payableAmount),
        );
      return createOrder(
        {
          reservation_id: reservationId,
          payment_method_code: content.methodCode,
          expected_payable_amount: content.payableAmount,
          voucher_code: content.voucherCode,
          terms_accepted: true,
        },
        idempotencyKey,
        { sessionId: checkout.sessionId },
      );
    },
    onSuccess: (order) => {
      useBookingStore.getState().setPaymentStage({ kind: "handoff", payUrl: handoffUrl(order, locale) });
    },
    onError: (error, content) => {
      lockRef.current = false;
      if (getSessionEndReason(error)) return;
      const { setPaymentStage } = useBookingStore.getState();
      if (!isApiError(error)) {
        setFailure({ kind: "unknown" });
        return;
      }
      if (
        error.code === API_ERROR_CODES.reservationNotFound ||
        error.code === API_ERROR_CODES.orderCancelled ||
        error.code === API_ERROR_CODES.orderPaymentExpired
      ) {
        setPaymentStage({ kind: "holdEnded" });
        return;
      }
      if (error.code === API_ERROR_CODES.eventCancelled) {
        setPaymentStage({ kind: "eventCancelled" });
        return;
      }
      if (error.code === API_ERROR_CODES.priceChanged) {
        // No order was created: show the new total at once, then read the whole checkout again
        // because the line prices may have changed too. The buyer presses pay again to confirm.
        const detail = priceChangedDetail(error);
        if (detail) {
          queryClient.setQueryData<Checkout>(checkoutKey, (current) =>
            current ? { ...current, pricing: { ...current.pricing, payable: detail.payableAmount } } : current,
          );
        }
        void queryClient.invalidateQueries({ queryKey: checkoutKey });
        setFailure({
          kind: "priceChanged",
          previous: content.payableAmount,
          current: detail?.payableAmount ?? content.payableAmount,
        });
        return;
      }
      if (error.code === API_ERROR_CODES.freeOrderUnsupported) {
        setFailure({ kind: "freeOrderUnsupported" });
        return;
      }
      if (error.code.startsWith(VOUCHER_ERROR_PREFIX) && content.voucherCode) {
        void queryClient.invalidateQueries({ queryKey: checkoutKey });
        setFailure({ kind: "voucherInvalid", code: content.voucherCode });
        return;
      }
      setFailure({ kind: error.code === API_ERROR_CODES.network ? "network" : "unknown" });
    },
  });

  // The route stays mounted (hidden) after leaving it with cacheComponents: forget the attempt when
  // the page is hidden, so coming back offers the payment button again.
  const { reset } = mutation;
  useEffect(
    () => () => {
      reset();
      lockRef.current = false;
      setFailure(null);
    },
    [reset],
  );

  return {
    pay: (methodCode: string) => {
      if (lockRef.current || mutation.isPending || mutation.isSuccess) return;
      lockRef.current = true;
      setFailure(null);
      mutation.mutate({
        methodCode,
        payableAmount: checkout.pricing.payable,
        voucherCode: checkout.pricing.voucher?.code ?? null,
      });
    },
    isCreating: mutation.isPending || mutation.isSuccess,
    failure,
    dismissFailure: () => setFailure(null),
  };
}

/**
 * Step 3 stage of this tab, cleared when the payment page is left or hidden, so a later visit
 * starts from the payment button again.
 */
export function usePaymentStage() {
  const stage = useBookingStore((state) => state.paymentStage);
  useEffect(() => () => useBookingStore.getState().setPaymentStage(null), []);
  return stage;
}

/**
 * Sends the browser to the provider page once the order is created. Runs as an effect, after the
 * commit that switched the leave guard off, so the browser's "leave site?" prompt never blocks it.
 * @param payUrl provider page, or null while no order was created
 */
export function usePaymentRedirect(payUrl: string | null): void {
  useEffect(() => {
    if (payUrl) window.location.assign(payUrl);
  }, [payUrl]);
}
