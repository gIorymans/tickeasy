"use client";

import { useMutation, useQuery, useQueryClient, type Query } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { CANCELLATION_POLL_MS, CANCELLATION_QUOTE_REFRESH_MS } from "@/config/api";
import type { AppLocale } from "@/i18n/routing";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { getSessionEndReason } from "@/lib/auth/session-end-reason";
import {
  isActiveCancellation,
  rejectedReason,
  toCancellationQuote,
  toOrderCancellation,
} from "@/lib/tickets/cancellation";
import { toTicketDetail } from "@/lib/tickets/ticket-detail";
import {
  createOrderCancellation,
  fetchCancellationQuote,
  fetchOrderCancellation,
} from "@/services/cancellation-service";
import { loadTicketDetail } from "@/services/ticket-wallet-service";
import type {
  CancellationBlockedReason,
  CancellationQuote,
  OrderCancellation,
  OrderCancellationDto,
  TicketDetail,
} from "@/types/ticket";
import { QUERY_KEYS } from "./query-keys";
import { retryQuote } from "./use-cancellation-quote";
import { useOnlineStatus } from "./use-online-status";

function isNetworkError(error: unknown): boolean {
  return isApiError(error) && error.code === API_ERROR_CODES.network;
}

function accessError(error: unknown): "notFound" | "forbidden" | null {
  if (!isApiError(error)) return null;
  if (error.code === API_ERROR_CODES.ticketNotFound || error.code === API_ERROR_CODES.orderNotFound) {
    return "notFound";
  }
  if (error.code === API_ERROR_CODES.ticketAccessDenied) return "forbidden";
  return null;
}

function retryTransient(failureCount: number, error: unknown): boolean {
  return !isNetworkError(error) && accessError(error) === null && failureCount < 1;
}

/** What the screen shows below its header. */
export type CancelContent =
  | { kind: "loading" }
  /** Cancelling needs the gateway; nothing is decided offline. */
  | { kind: "offline" }
  | { kind: "error"; retry: () => void }
  /** The order already has a cancellation: its state and the refund. */
  | { kind: "status"; cancellation: OrderCancellation }
  /** The ticket was voided another way (the organizer cancelled the session or the event). */
  | { kind: "voided" }
  /** The preview: amounts and, when `quote.isCancellable` is false, why the request is refused. */
  | { kind: "quote"; quote: CancellationQuote };

export type CancelTicketView =
  | { kind: "loading" }
  | { kind: "notFound" }
  | { kind: "forbidden" }
  | { kind: "error"; isOffline: boolean; retry: () => void }
  | { kind: "ready"; detail: TicketDetail; content: CancelContent };

/** Why the request was not taken, while the buyer can still try again. */
export type SubmitFailure = "network" | "unknown";

export interface CancelAction {
  /** Sends the request; ignored while one is running or after it was taken. */
  submit: () => void;
  isSubmitting: boolean;
  /** Shown in the confirmation dialog, which stays open to try again with the same key. */
  failure: SubmitFailure | null;
  /** What the request of an `unknown` failure rejected with. */
  failureCause: unknown;
  /** The gateway refused the order when the request arrived; the dialog closes and the reason shows. */
  rejection: { reason: CancellationBlockedReason | null } | null;
  /** The request was taken: the screen now reports on the cancellation. */
  isDone: boolean;
  /** Forgets the last failure and refusal, e.g. when the dialog opens again. */
  clearFeedback: () => void;
}

/** Ticket queries to read again once the cancellation changed the tickets, except the cancellation itself. */
function isTicketQueryToRefresh(query: Query): boolean {
  return query.queryKey[0] === QUERY_KEYS.myTickets[0] && query.queryKey[1] !== "cancellation";
}

function pollWhileRefunding(query: Query<OrderCancellationDto | null>): number | false {
  const status = query.state.data?.status;
  return status === "PENDING" || status === "PROCESSING" ? CANCELLATION_POLL_MS : false;
}

/**
 * "Yêu cầu hủy vé" (TASK 13, FR29): the ticket, then the cancellation of its order when one exists,
 * otherwise the gateway's quote. The whole order is cancelled (buyer-order-cancellation-flow 1.1).
 * While the refund waits for MoMo the cancellation is read again every few seconds.
 */
export function useCancelTicket(ticketId: string): { view: CancelTicketView; action: CancelAction } {
  const locale = useLocale() as AppLocale;
  const isOnline = useOnlineStatus();
  const queryClient = useQueryClient();

  const ticket = useQuery({
    queryKey: QUERY_KEYS.ticketDetail(ticketId),
    queryFn: ({ signal }) => loadTicketDetail(ticketId, signal),
    networkMode: "always",
    retry: retryTransient,
  });
  const dto = ticket.data?.detail ?? null;
  const orderId = dto?.order_id ?? null;

  const cancellation = useQuery({
    queryKey: QUERY_KEYS.orderCancellation(orderId ?? ""),
    queryFn: ({ signal }) => fetchOrderCancellation(orderId ?? "", signal),
    enabled: orderId !== null && isOnline,
    networkMode: "always",
    retry: retryTransient,
    refetchInterval: pollWhileRefunding,
  });
  const activeCancellation = isActiveCancellation(cancellation.data) ? cancellation.data : null;
  const hasCancellation = activeCancellation !== null;

  const quote = useQuery({
    queryKey: QUERY_KEYS.cancellationQuote(orderId ?? ""),
    queryFn: ({ signal }) => fetchCancellationQuote(orderId ?? "", signal),
    enabled: orderId !== null && isOnline && cancellation.isSuccess && !hasCancellation,
    networkMode: "always",
    retry: retryQuote,
    // A tier may end while the screen stays open.
    refetchInterval: CANCELLATION_QUOTE_REFRESH_MS,
  });

  // Once the refund settles, the ticket list and detail show the new tags.
  const cancellationStatus = cancellation.data?.status;
  const previousStatus = useRef(cancellationStatus);
  useEffect(() => {
    if (previousStatus.current !== undefined && previousStatus.current !== cancellationStatus) {
      void queryClient.invalidateQueries({ predicate: isTicketQueryToRefresh });
    }
    previousStatus.current = cancellationStatus;
  }, [cancellationStatus, queryClient]);

  const [failure, setFailure] = useState<SubmitFailure | null>(null);
  const [rejection, setRejection] = useState<CancelAction["rejection"]>(null);
  // Same key for every attempt of the request (double click, retry after a lost connection).
  const idempotencyKey = useRef<string | null>(null);
  // Blocks a second click fired before the pending state re-renders the button.
  const lock = useRef(false);

  const mutation = useMutation({
    mutationFn: ({ id, key }: { id: string; key: string }) => createOrderCancellation(id, key),
    onSuccess: (result, { id }) => {
      queryClient.setQueryData(QUERY_KEYS.orderCancellation(id), result);
      void queryClient.invalidateQueries({ predicate: isTicketQueryToRefresh });
    },
    onError: (error, { id }) => {
      lock.current = false;
      if (getSessionEndReason(error)) return;
      if (isApiError(error) && error.code === API_ERROR_CODES.cancellationRejected) {
        idempotencyKey.current = null;
        setRejection({ reason: rejectedReason(error.details) });
        void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.cancellationQuote(id) });
        return;
      }
      if (isApiError(error) && error.code === API_ERROR_CODES.cancellationExists) {
        // Sent from another tab or device: report on that one.
        void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.orderCancellation(id) });
        return;
      }
      setFailure(isNetworkError(error) ? "network" : "unknown");
    },
  });

  const detail = useMemo(() => (dto ? toTicketDetail(dto, dto, locale) : null), [dto, locale]);

  const action: CancelAction = {
    submit: () => {
      if (!orderId || lock.current || mutation.isPending || mutation.isSuccess) return;
      lock.current = true;
      setFailure(null);
      setRejection(null);
      idempotencyKey.current ??= crypto.randomUUID();
      mutation.mutate({ id: orderId, key: idempotencyKey.current });
    },
    isSubmitting: mutation.isPending,
    failure,
    failureCause: mutation.error,
    rejection,
    isDone: mutation.isSuccess,
    clearFeedback: () => {
      setFailure(null);
      setRejection(null);
    },
  };

  const retryAll = () => {
    if (cancellation.isError) void cancellation.refetch();
    else void quote.refetch();
  };

  let view: CancelTicketView;
  const access = accessError(ticket.error) ?? accessError(cancellation.error) ?? accessError(quote.error);
  if (access) {
    view = { kind: access };
  } else if (!detail) {
    view =
      ticket.isError || (!isOnline && !ticket.isFetching)
        ? { kind: "error", isOffline: !isOnline || isNetworkError(ticket.error), retry: () => void ticket.refetch() }
        : { kind: "loading" };
  } else {
    let content: CancelContent;
    if (activeCancellation) content = { kind: "status", cancellation: toOrderCancellation(activeCancellation) };
    else if (!isOnline || isNetworkError(cancellation.error) || isNetworkError(quote.error)) content = { kind: "offline" };
    else if (cancellation.isError) content = { kind: "error", retry: retryAll };
    else if (cancellation.isPending) content = { kind: "loading" };
    else if (detail.ticket.status === "VOIDED" || detail.group.isCancelled) content = { kind: "voided" };
    else if (quote.data) content = { kind: "quote", quote: toCancellationQuote(quote.data, locale) };
    else if (quote.isError) content = { kind: "error", retry: retryAll };
    else content = { kind: "loading" };
    view = { kind: "ready", detail, content };
  }

  return { view, action };
}
