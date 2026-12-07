"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect, useMemo } from "react";
import { QR_CREDENTIAL_REFRESH_MS } from "@/config/api";
import type { AppLocale } from "@/i18n/routing";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import {
  qrStateFromCredential,
  qrStateOffline,
  toTicketDetail,
  type TicketQrState,
} from "@/lib/tickets/ticket-detail";
import { checkinClosesAt } from "@/lib/tickets/ticket-groups";
import { keepTicketPagesOffline } from "@/lib/tickets/ticket-service-worker";
import {
  asTicketDetail,
  loadTicketDetail,
  readOfflineQrKey,
  readOfflineTicket,
  refreshQrCredential,
} from "@/services/ticket-wallet-service";
import type { TicketDetail } from "@/types/ticket";
import { QUERY_KEYS } from "./query-keys";
import { useOnlineStatus } from "./use-online-status";
import { useServerNow } from "./use-server-now";
import { walletPagePaths } from "./use-my-tickets";

function isNetworkError(error: unknown): boolean {
  return isApiError(error) && error.code === API_ERROR_CODES.network;
}

/** The ticket is not the buyer's to see: retrying or falling back to the wallet does not help. */
function accessError(error: unknown): "notFound" | "forbidden" | null {
  if (!isApiError(error)) return null;
  if (error.code === API_ERROR_CODES.ticketNotFound) return "notFound";
  if (error.code === API_ERROR_CODES.ticketAccessDenied) return "forbidden";
  return null;
}

// A network failure falls back to the wallet at once; a 404 or 403 is final.
function retryTransient(failureCount: number, error: unknown): boolean {
  return !isNetworkError(error) && accessError(error) === null && failureCount < 1;
}

/** What the QR frame shows, or why it cannot show anything yet. */
export type QrPanelView =
  | { kind: "loading" }
  /** The gateway failed for another reason than the network and the device holds no key. */
  | { kind: "error"; retry: () => void }
  | {
      kind: "state";
      state: TicketQrState;
      /**
       * `live`: decided by the gateway now. Otherwise the state comes from this device: `offline`
       * when the browser has no network, `unreachable` when it has but the gateway did not answer.
       */
      source: "live" | "offline" | "unreachable";
    };

export type TicketDetailView =
  | { kind: "loading" }
  | { kind: "notFound" }
  | { kind: "forbidden" }
  /** Nothing to show: the gateway failed, or the device is offline without a saved copy. */
  | { kind: "error"; isOffline: boolean; retry: () => void }
  | {
      kind: "ready";
      detail: TicketDetail;
      qr: QrPanelView;
      /** Gateway time, epoch milliseconds. */
      now: number;
      /** Epoch milliseconds the shown copy was saved on this device; null while the detail is live. */
      savedAt: number | null;
      isOnline: boolean;
    };

/**
 * Ticket detail with its QR state (TASK 12, dynamic-qr-flow.md 1.2). Online, the detail and the QR
 * credential come from the gateway, the credential is read again every 60 seconds and when the
 * network returns, and both are saved on the device. Offline, or when the gateway cannot be
 * reached, the copy saved on the device is shown and the saved key keeps signing codes.
 * The QR key stays in memory and IndexedDB only; it is never logged.
 */
export function useTicketDetail(ticketId: string): TicketDetailView {
  const locale = useLocale() as AppLocale;
  const isOnline = useOnlineStatus();

  const live = useQuery({
    queryKey: QUERY_KEYS.ticketDetail(ticketId),
    queryFn: ({ signal }) => loadTicketDetail(ticketId, signal),
    networkMode: "always",
    retry: retryTransient,
  });
  const credential = useQuery({
    queryKey: QUERY_KEYS.qrCredential(ticketId),
    queryFn: ({ signal }) => refreshQrCredential(ticketId, signal),
    networkMode: "always",
    retry: retryTransient,
    refetchInterval: QR_CREDENTIAL_REFRESH_MS,
    // The key must not outlive the screen in the query cache.
    gcTime: 0,
  });

  const detailNeedsWallet = !live.data && ((live.isError && isNetworkError(live.error)) || !isOnline);
  const offlineTicket = useQuery({
    queryKey: QUERY_KEYS.offlineTicket(ticketId),
    queryFn: () => readOfflineTicket(ticketId),
    enabled: detailNeedsWallet,
    networkMode: "always",
    retry: false,
    staleTime: 0,
  });
  const credentialFailed = credential.isError && accessError(credential.error) === null;
  const keyNeedsWallet = !credential.data && (credentialFailed || !isOnline);
  const offlineKey = useQuery({
    queryKey: QUERY_KEYS.offlineQrKey(ticketId),
    queryFn: () => readOfflineQrKey(ticketId),
    enabled: keyNeedsWallet,
    networkMode: "always",
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });

  const savedTicket = live.data ? null : (offlineTicket.data ?? null);
  const ticketDto = live.data?.detail ?? savedTicket?.ticket ?? null;
  const fullDetail = live.data?.detail ?? (savedTicket ? asTicketDetail(savedTicket.ticket) : null);
  const clockOffsetMs =
    credential.data?.clockOffsetMs ?? live.data?.clockOffsetMs ?? savedTicket?.clockOffsetMs ?? 0;
  const now = useServerNow(clockOffsetMs);
  const detail = useMemo(
    () => (ticketDto ? toTicketDetail(ticketDto, fullDetail, locale) : null),
    [ticketDto, fullDetail, locale],
  );

  // A ticket scanned or voided while the screen is open: read the detail again so tags follow.
  const qrState = credential.data?.credential.qr_state;
  const liveStatus = live.data?.detail.status;
  const { refetch: refetchDetail } = live;
  useEffect(() => {
    if (liveStatus === "VALID" && (qrState === "USED" || qrState === "VOIDED")) void refetchDetail();
  }, [liveStatus, qrState, refetchDetail]);

  // Keep this page and its assets for offline use while its code is open.
  const { mutate: keepPageOffline } = useMutation({
    mutationFn: () => keepTicketPagesOffline(walletPagePaths([ticketId])),
    onError: (error) => console.error("The ticket page could not be kept for offline use", error),
  });
  const isActiveLive = qrState === "ACTIVE" && Boolean(live.data);
  useEffect(() => {
    if (isActiveLive) keepPageOffline();
  }, [isActiveLive, keepPageOffline]);

  const access = accessError(live.error) ?? accessError(credential.error);
  if (access) return { kind: access };

  if (!detail || now === null) {
    if (live.isPending && isOnline) return { kind: "loading" };
    if (detailNeedsWallet && offlineTicket.isPending) return { kind: "loading" };
    if (live.isError || !isOnline) {
      const isOffline = !isOnline || isNetworkError(live.error);
      return { kind: "error", isOffline, retry: () => void live.refetch() };
    }
    return { kind: "loading" };
  }

  let qr: QrPanelView;
  if (credential.data && ticketDto) {
    qr = {
      kind: "state",
      state: qrStateFromCredential(credential.data.credential, credential.data.clockOffsetMs, ticketDto, now),
      // Read before the network dropped: the code keeps working from the key already in memory.
      source: isOnline ? "live" : "offline",
    };
  } else if (keyNeedsWallet && ticketDto) {
    const isUnreachable = isOnline && !isNetworkError(credential.error);
    if (offlineKey.isPending) qr = { kind: "loading" };
    else if (isUnreachable && !offlineKey.data) qr = { kind: "error", retry: () => void credential.refetch() };
    else {
      const closesAt = fullDetail?.session.checkin_closes_at ?? checkinClosesAt(ticketDto);
      qr = {
        kind: "state",
        state: qrStateOffline(offlineKey.data ?? null, ticketDto, closesAt, now),
        source: isOnline ? "unreachable" : "offline",
      };
    }
  } else {
    qr = { kind: "loading" };
  }

  return { kind: "ready", detail, qr, now, savedAt: savedTicket?.savedAt ?? null, isOnline };
}
