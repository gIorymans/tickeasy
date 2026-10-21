"use client";

import { useQuery } from "@tanstack/react-query";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { fetchCancellationQuote } from "@/services/cancellation-service";
import type { CancellationBlockedReason } from "@/types/ticket";
import { QUERY_KEYS } from "./query-keys";
import { useOnlineStatus } from "./use-online-status";

export type CancellationView =
  | { kind: "loading" }
  /** Cancelling needs the gateway: the request and the refund run online only. */
  | { kind: "offline" }
  | { kind: "error"; retry: () => void }
  | { kind: "allowed" }
  /** `reason` is null when the gateway gives none. */
  | { kind: "blocked"; reason: CancellationBlockedReason | null };

/** A network failure is reported as offline at once; other failures are retried once. */
export function retryQuote(failureCount: number, error: unknown): boolean {
  return !(isApiError(error) && error.code === API_ERROR_CODES.network) && failureCount < 1;
}

/**
 * Whether the buyer may ask to cancel the ticket's order right now, as the gateway judges it from
 * the order's policy snapshot (buyer-order-cancellation-flow.md 1.2, 6). Read while online.
 */
export function useCancellationQuote(orderId: string): CancellationView {
  const isOnline = useOnlineStatus();
  const query = useQuery({
    queryKey: QUERY_KEYS.cancellationQuote(orderId),
    queryFn: ({ signal }) => fetchCancellationQuote(orderId, signal),
    enabled: isOnline,
    networkMode: "always",
    retry: retryQuote,
  });

  if (!isOnline || (query.isError && isApiError(query.error) && query.error.code === API_ERROR_CODES.network)) {
    return { kind: "offline" };
  }
  if (query.data) {
    const { is_cancellable: isCancellable, blocked_reason: reason } = query.data;
    return isCancellable ? { kind: "allowed" } : { kind: "blocked", reason };
  }
  if (query.isError) return { kind: "error", retry: () => void query.refetch() };
  return { kind: "loading" };
}
