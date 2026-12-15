"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { WAITING_ROOM_MAX_RETRIES, WAITING_ROOM_RETRY_MAX_DELAY_MS, WAITING_ROOM_UPDATE_MS } from "@/config/api";
import { bookingTicketsPath } from "@/config/routes";
import { useRouter } from "@/i18n/navigation";
import { API_ERROR_CODES, ApiError, isApiError } from "@/lib/api/api-error";
import { getSessionEndReason } from "@/lib/auth/session-end-reason";
import {
  forgetWaitingRoomEntryId,
  readWaitingRoomEntryId,
  trackWaitingRoomEntry,
} from "@/lib/waiting-room/entry-storage";
import {
  fetchWaitingRoomEntry,
  followWaitingRoomEntry,
  joinWaitingRoom,
} from "@/services/waiting-room-service";
import type { WaitingRoomEntry } from "@/types/waiting-room";
import { QUERY_KEYS } from "./query-keys";
import { useOnlineStatus } from "./use-online-status";
import { useTabLock } from "./use-tab-lock";

/** How long "Đã kết nối lại" stays on screen after the connection comes back. */
const RECONNECTED_NOTICE_MS = 6_000;

/** Silence after which the update stream is considered dead: three missed updates. */
const STREAM_STALL_MS = WAITING_ROOM_UPDATE_MS * 3;

/** Gateway answers worth retrying: no response at all, or the gateway is overloaded. */
const TRANSIENT_STATUSES: ReadonlySet<number> = new Set([0, 502, 503, 504]);

function isTransientError(error: unknown): boolean {
  return isApiError(error) && TRANSIENT_STATUSES.has(error.status);
}

function retryDelayMs(attempt: number): number {
  return Math.min(1_000 * 2 ** attempt, WAITING_ROOM_RETRY_MAX_DELAY_MS);
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(resolve, ms);
    signal.addEventListener("abort", () => window.clearTimeout(timer), { once: true });
  });
}

export type WaitingRoomConnection = "online" | "reconnecting" | "reconnected";

export type WaitingRoomView =
  /** Checking whether another tab already waits for this session, or the session is ending. */
  | { kind: "checking" }
  | { kind: "otherTab" }
  | { kind: "joining"; isReconnecting: boolean }
  | { kind: "notFound" }
  /** The waiting room of the session opens 30 minutes before the sale starts; it is too early. */
  | { kind: "notOpen" }
  /** The gateway did not answer after every retry, or failed for good. */
  | { kind: "failed" }
  /** The place in the queue or the queue pass is gone; joining again starts at the back. */
  | { kind: "lost" }
  /** Joined before the sale start; the order is drawn at random when it starts. */
  | { kind: "preQueue"; entry: WaitingRoomEntry; connection: WaitingRoomConnection }
  | { kind: "waiting"; entry: WaitingRoomEntry; connection: WaitingRoomConnection }
  | { kind: "admitted"; entry: WaitingRoomEntry }
  | { kind: "closed"; entry: WaitingRoomEntry };

export interface WaitingRoom {
  view: WaitingRoomView;
  /** Last entry received, kept after a failure. */
  entry: WaitingRoomEntry | null;
  /** Epoch milliseconds of the last successful update, 0 before the first one. */
  updatedAt: number;
  /** True while a retry or a rejoin is in flight. */
  isRefreshing: boolean;
  /** Retries after a failure; after a lost place it joins again at the back of the queue. */
  retry: () => void;
  /** Moves the place in the queue from the other tab to this one. */
  takeOver: () => void;
}

/**
 * Connection phase shown with the position: `reconnecting` while disconnected and until the
 * first update after reconnecting has arrived, then `reconnected` for a few seconds.
 * State is adjusted during render (no effect) when the inputs change.
 * @param isDisconnected offline, or the update stream is down
 * @param isFetching a request is in flight
 */
function useConnectionPhase(isDisconnected: boolean, isFetching: boolean): WaitingRoomConnection {
  const [phase, setPhase] = useState<WaitingRoomConnection>("online");

  if (isDisconnected && phase !== "reconnecting") setPhase("reconnecting");
  else if (!isDisconnected && phase === "reconnecting" && !isFetching) setPhase("reconnected");

  useEffect(() => {
    if (phase !== "reconnected") return;
    const timer = window.setTimeout(() => setPhase("online"), RECONNECTED_NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  return phase;
}

interface StreamState {
  /** Entry and attempt the state belongs to, so a new entry or a retry starts clean. */
  key: string;
  /** Consecutive failed connections since the last update arrived. */
  failures: number;
  /** Failure that ended the stream for good. */
  error: unknown;
}

/**
 * Keeps a waiting entry up to date over the gateway's SSE stream, reconnecting with backoff when
 * the connection drops and straight away when the gateway closes the stream after its timeout.
 * @param entryId entry to follow, or null when nothing is waiting
 * @param attempt bumped by a manual retry to reopen a stream that failed for good
 * @param onEntry applies one update
 * @returns failures of the current stream
 */
function useEntryStream(
  entryId: string | null,
  attempt: number,
  onEntry: (entry: WaitingRoomEntry) => void,
): { failures: number; error: unknown } {
  const [state, setState] = useState<StreamState | null>(null);
  const key = `${entryId}:${attempt}`;

  useEffect(() => {
    if (!entryId) return;
    const controller = new AbortController();
    const { signal } = controller;

    void (async () => {
      let failures = 0;
      while (!signal.aborted) {
        let received = false;
        let failure: unknown = null;
        // The gateway keeps the stream open but skips updates while its storage is down, so a
        // silent stream is dropped and reopened; the reconnect then reports the outage.
        const connection = new AbortController();
        const abortConnection = () => connection.abort();
        signal.addEventListener("abort", abortConnection, { once: true });
        let stallTimer = window.setTimeout(abortConnection, STREAM_STALL_MS);
        try {
          await followWaitingRoomEntry({
            entryId,
            signal: connection.signal,
            onEntry: (entry) => {
              received = true;
              window.clearTimeout(stallTimer);
              stallTimer = window.setTimeout(abortConnection, STREAM_STALL_MS);
              if (failures > 0) {
                failures = 0;
                setState({ key, failures, error: null });
              }
              onEntry(entry);
            },
          });
          // A stream closed without a single update is treated like a dropped one, so a
          // misbehaving proxy cannot make this loop reconnect without pause.
          if (!received) failure = new ApiError(API_ERROR_CODES.network, "Empty event stream", 0);
        } catch (error) {
          failure = connection.signal.aborted ? new ApiError(API_ERROR_CODES.network, "Event stream stalled", 0) : error;
        } finally {
          window.clearTimeout(stallTimer);
          signal.removeEventListener("abort", abortConnection);
        }
        if (signal.aborted) return;
        if (!failure) continue;
        if (!isTransientError(failure) || failures >= WAITING_ROOM_MAX_RETRIES) {
          setState({ key, failures, error: failure });
          return;
        }
        failures += 1;
        setState({ key, failures, error: null });
        await wait(retryDelayMs(failures), signal);
      }
    })();
    // A terminal update changes `entryId` to null, which closes the stream here.
    return () => controller.abort();
  }, [entryId, key, onEntry]);

  return state?.key === key ? state : { failures: 0, error: null };
}

/**
 * Virtual waiting room of one session: joins the gateway queue (or, before the sale start, the
 * draw), follows the position over SSE and moves to booking step 1 once admitted, with the queue
 * pass kept for the hold. The open stream keeps the buyer present for the gateway.
 * - Only one tab of the browser follows the entry (Web Locks); the others report `otherTab`.
 * - The entry id is kept per tab, so a dropped connection or a reload resumes the same place;
 *   transient failures are retried with backoff while the last position stays on screen.
 * @param sessionId `event_sessions` id from the URL
 */
export function useWaitingRoom(sessionId: string): WaitingRoom {
  const locale = useLocale();
  const router = useRouter();
  const queryClient = useQueryClient();
  const isOnline = useOnlineStatus();
  const lock = useTabLock(`tickeasy-waiting-room:${sessionId}`);

  const query = useQuery({
    queryKey: QUERY_KEYS.waitingRoom(sessionId, locale),
    queryFn: async ({ signal }) => {
      const storedId = readWaitingRoomEntryId(sessionId);
      try {
        const entry = storedId
          ? await fetchWaitingRoomEntry({ entryId: storedId, signal })
          : await joinWaitingRoom({ sessionId, signal });
        return trackWaitingRoomEntry(entry);
      } catch (error) {
        if (isApiError(error) && error.code === API_ERROR_CODES.waitingRoomEntryExpired) {
          forgetWaitingRoomEntryId(sessionId);
        }
        throw error;
      }
    },
    enabled: lock.state === "held",
    refetchOnWindowFocus: false,
    retry: (failureCount, error) => isTransientError(error) && failureCount < WAITING_ROOM_MAX_RETRIES,
    retryDelay: retryDelayMs,
    // A cached position from an earlier visit would be wrong; always start from the gateway.
    gcTime: 0,
  });

  const isQueued = query.data?.status === "WAITING" || query.data?.status === "PRE_QUEUE";
  const followedId = isQueued ? (query.data?.id ?? null) : null;
  const [streamAttempt, setStreamAttempt] = useState(0);
  const onEntry = useCallback(
    (entry: WaitingRoomEntry) => {
      queryClient.setQueryData(QUERY_KEYS.waitingRoom(sessionId, locale), trackWaitingRoomEntry(entry));
    },
    [queryClient, sessionId, locale],
  );
  const stream = useEntryStream(followedId, streamAttempt, onEntry);
  const error = query.error ?? stream.error;

  const isReconnecting =
    !isOnline ||
    query.fetchStatus === "paused" ||
    (query.status !== "error" && query.failureCount > 0) ||
    stream.failures > 0;
  const connection = useConnectionPhase(isReconnecting, query.isFetching);

  // A buyer admitted without ever waiting did not queue; "Đã đến lượt của bạn" would only get in
  // the way of the redirect, so the skeleton stays until step 1 opens.
  const [hasWaited, setHasWaited] = useState(false);
  if (isQueued && !hasWaited) setHasWaited(true);

  let view: WaitingRoomView;
  if (lock.state === "pending") view = { kind: "checking" };
  else if (lock.state === "heldElsewhere") view = { kind: "otherTab" };
  else if (error) {
    if (getSessionEndReason(error)) view = { kind: "checking" };
    else if (isApiError(error) && error.code === API_ERROR_CODES.waitingRoomEntryExpired) view = { kind: "lost" };
    else if (
      isApiError(error) &&
      (error.code === API_ERROR_CODES.sessionNotFound || error.code === API_ERROR_CODES.waitingRoomSessionInvalid)
    ) {
      view = { kind: "notFound" };
    } else if (isApiError(error) && error.code === API_ERROR_CODES.waitingRoomNotOpen) {
      view = { kind: "notOpen" };
    } else view = { kind: "failed" };
  } else if (!query.data) view = { kind: "joining", isReconnecting };
  else if (query.data.status === "ADMITTED") {
    view = hasWaited ? { kind: "admitted", entry: query.data } : { kind: "joining", isReconnecting: false };
  } else if (query.data.status === "EXPIRED") view = { kind: "lost" };
  else if (query.data.status === "PRE_QUEUE") view = { kind: "preQueue", entry: query.data, connection };
  else if (query.data.status === "WAITING") view = { kind: "waiting", entry: query.data, connection };
  else view = { kind: "closed", entry: query.data };

  const isAdmitted = lock.state === "held" && !error && query.data?.status === "ADMITTED";
  useEffect(() => {
    // Replace, so Back from step 1 does not land in a queue that is already finished.
    if (isAdmitted) router.replace(bookingTicketsPath(sessionId));
  }, [isAdmitted, router, sessionId]);

  return {
    view,
    entry: query.data ?? null,
    updatedAt: query.dataUpdatedAt,
    isRefreshing: query.isFetching,
    retry: () => {
      if (isApiError(stream.error) && stream.error.code === API_ERROR_CODES.waitingRoomEntryExpired) {
        forgetWaitingRoomEntryId(sessionId);
      }
      // Reload the entry (or join again once forgotten) and reopen its stream from scratch.
      setStreamAttempt((value) => value + 1);
      void query.refetch();
    },
    takeOver: lock.takeOver,
  };
}
