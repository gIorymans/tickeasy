"use client";

import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect, useMemo } from "react";
import { MY_TICKETS_REFRESH_MS, PAST_TICKETS_PAGE_SIZE } from "@/config/api";
import { ROUTES, ticketDetailPath } from "@/config/routes";
import { getPathname } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { readWalletSnapshot } from "@/lib/tickets/offline-wallet";
import { groupTickets, nextQrOpening, splitIntoTicketCards } from "@/lib/tickets/ticket-groups";
import { keepTicketPagesOffline } from "@/lib/tickets/ticket-service-worker";
import { fetchPastTickets, fetchUpcomingTickets } from "@/services/ticket-service";
import { syncOfflineWallet } from "@/services/ticket-wallet-service";
import type { TicketGroup } from "@/types/ticket";
import { QUERY_KEYS } from "./query-keys";
import { useOnlineStatus } from "./use-online-status";
import { useServerNow } from "./use-server-now";

/** setTimeout cannot wait longer than this (about 24.8 days). */
const MAX_TIMEOUT_MS = 2_147_483_647;

function isNetworkError(error: unknown): boolean {
  return isApiError(error) && error.code === API_ERROR_CODES.network;
}

// A network failure falls back to the offline wallet at once instead of waiting for retries.
function retryUnlessOffline(failureCount: number, error: unknown): boolean {
  return !isNetworkError(error) && failureCount < 1;
}

export type UpcomingTicketsView =
  | { kind: "loading" }
  /** Nothing to show: the gateway failed, or the device is offline with no saved tickets. */
  | { kind: "error"; isOffline: boolean; retry: () => void }
  | {
      kind: "ready";
      /** One card per ticket, nearest session first. */
      cards: TicketGroup[];
      /** Gateway time, epoch milliseconds. */
      now: number;
      /** `wallet`: the gateway could not be reached, the list is the copy saved on this device. */
      source: "live" | "wallet";
      /** Epoch milliseconds the wallet copy was saved; null for a live list. */
      savedAt: number | null;
    };

export interface UpcomingTickets {
  view: UpcomingTicketsView;
  isOnline: boolean;
  /** The list could not be saved for offline use (storage or service worker unavailable). */
  isWalletUnavailable: boolean;
}

/** Locale-prefixed paths of the pages the offline wallet keeps: the list and the open QR codes. */
export function walletPagePaths(ticketIds: string[]): string[] {
  const hrefs = [ROUTES.myTickets, ...ticketIds.map(ticketDetailPath)];
  return routing.locales.flatMap((locale) => hrefs.map((href) => getPathname({ href, locale })));
}

/**
 * Upcoming tickets of the buyer, nearest session first. Each successful read is saved on the device
 * with the QR keys of the tickets whose QR code is open; when the gateway cannot be reached the
 * saved copy is shown instead (offline wallet). The list is read again every few minutes and when
 * the next QR code opens, so tags change on time.
 */
export function useUpcomingTickets(): UpcomingTickets {
  const locale = useLocale() as AppLocale;
  const isOnline = useOnlineStatus();

  const live = useQuery({
    queryKey: QUERY_KEYS.upcomingTickets,
    queryFn: ({ signal }) => fetchUpcomingTickets(signal),
    // Always try, so an offline device fails fast and falls back to the wallet.
    networkMode: "always",
    retry: retryUnlessOffline,
    refetchInterval: MY_TICKETS_REFRESH_MS,
  });

  const needsWallet = !live.data && (live.isError || !isOnline);
  const wallet = useQuery({
    queryKey: QUERY_KEYS.ticketWallet,
    queryFn: readWalletSnapshot,
    enabled: needsWallet,
    networkMode: "always",
    retry: false,
    staleTime: 0,
  });

  const sync = useMutation({
    mutationFn: async (batch: Parameters<typeof syncOfflineWallet>[0]) => {
      const keyIds = await syncOfflineWallet(batch);
      await keepTicketPagesOffline(walletPagePaths(keyIds));
    },
  });
  const { mutate: syncWallet } = sync;
  useEffect(() => {
    if (live.data) syncWallet(live.data);
  }, [live.data, syncWallet]);

  const batch = live.data ?? wallet.data ?? null;
  const now = useServerNow(batch?.clockOffsetMs ?? 0);
  const cards = useMemo(
    () => (batch ? splitIntoTicketCards(groupTickets(batch.tickets, locale, "asc")) : []),
    [batch, locale],
  );

  // Read the list again when the next QR code opens, which also saves its key for offline use.
  const nextOpening = now === null ? null : nextQrOpening(cards, now);
  const { refetch } = live;
  useEffect(() => {
    if (nextOpening === null || now === null) return;
    const delay = nextOpening - now;
    if (delay <= 0 || delay > MAX_TIMEOUT_MS) return;
    const timer = window.setTimeout(() => void refetch(), delay);
    return () => window.clearTimeout(timer);
  }, [nextOpening, now, refetch]);

  const retry = () => void live.refetch();
  let view: UpcomingTicketsView;
  if (batch && now !== null) {
    view = {
      kind: "ready",
      cards,
      now,
      source: live.data ? "live" : "wallet",
      savedAt: live.data ? null : (wallet.data?.savedAt ?? null),
    };
  } else if (live.isPending && isOnline) {
    view = { kind: "loading" };
  } else if (needsWallet && (wallet.isPending || wallet.isFetching)) {
    view = { kind: "loading" };
  } else if (live.isError || !isOnline) {
    view = { kind: "error", isOffline: !isOnline || isNetworkError(live.error), retry };
  } else {
    view = { kind: "loading" };
  }

  return { view, isOnline, isWalletUnavailable: sync.isError };
}

export type PastTicketsView =
  | { kind: "loading" }
  | { kind: "error"; isOffline: boolean; retry: () => void }
  | {
      kind: "ready";
      /** One card per ticket, newest session first. */
      cards: TicketGroup[];
      now: number;
      hasNext: boolean;
      isFetchingNext: boolean;
      /** Loading the next page failed; the loaded pages stay on screen. */
      isNextError: boolean;
      fetchNext: () => void;
    };

/**
 * Tickets of sessions already over, newest first, one page at a time. Only read while the tab is
 * open (or to tell an empty account from one with only past tickets); not kept offline.
 * @param enabled false until the list is needed
 */
export function usePastTickets(enabled: boolean): PastTicketsView {
  const locale = useLocale() as AppLocale;
  const isOnline = useOnlineStatus();

  const query = useInfiniteQuery({
    queryKey: QUERY_KEYS.pastTickets,
    queryFn: ({ pageParam, signal }) =>
      fetchPastTickets({ page: pageParam, pageSize: PAST_TICKETS_PAGE_SIZE, signal }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasNext ? last.page + 1 : undefined),
    enabled,
    networkMode: "always",
    retry: retryUnlessOffline,
  });

  const pages = query.data?.pages;
  const clockOffsetMs = pages?.[0]?.clockOffsetMs ?? 0;
  const now = useServerNow(clockOffsetMs);
  const cards = useMemo(
    () => (pages ? splitIntoTicketCards(groupTickets(pages.flatMap((page) => page.tickets), locale, "desc")) : []),
    [pages, locale],
  );

  if (pages && now !== null) {
    return {
      kind: "ready",
      cards,
      now,
      hasNext: query.hasNextPage,
      isFetchingNext: query.isFetchingNextPage,
      isNextError: query.isFetchNextPageError,
      fetchNext: () => void query.fetchNextPage(),
    };
  }
  if (query.isError) {
    return { kind: "error", isOffline: !isOnline || isNetworkError(query.error), retry: () => void query.refetch() };
  }
  return { kind: "loading" };
}
