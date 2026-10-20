"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";
import {
  WAITING_ROOM_MAX_RETRIES,
  WAITING_ROOM_POLL_MS,
  WAITING_ROOM_RETRY_MAX_DELAY_MS,
} from "@/config/api";
import { bookingTicketsPath } from "@/config/routes";
import { useRouter } from "@/i18n/navigation";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { getSessionEndReason } from "@/lib/auth/session-end-reason";
import {
  forgetWaitingRoomEntryId,
  readWaitingRoomEntryId,
  rememberWaitingRoomEntryId,
} from "@/lib/waiting-room/entry-storage";
import { fetchWaitingRoomEntry, joinWaitingRoom } from "@/services/waiting-room-service";
import type { WaitingRoomEntry } from "@/types/waiting-room";
import { QUERY_KEYS } from "./query-keys";
import { useOnlineStatus } from "./use-online-status";
import { useTabLock } from "./use-tab-lock";

/** How long "Đã kết nối lại" stays on screen after the connection comes back. */
const RECONNECTED_NOTICE_MS = 6_000;

/** Gateway answers worth retrying: no response at all, or the gateway is overloaded. */
const TRANSIENT_STATUSES: ReadonlySet<number> = new Set([0, 502, 503, 504]);

function isTransientError(error: unknown): boolean {
  return isApiError(error) && TRANSIENT_STATUSES.has(error.status);
}

export type WaitingRoomConnection = "online" | "reconnecting" | "reconnected";

export type WaitingRoomView =
  /** Checking whether another tab already waits for this session, or the session is ending. */
  | { kind: "checking" }
  | { kind: "otherTab" }
  | { kind: "joining"; isReconnecting: boolean }
  | { kind: "notFound" }
  /** The gateway did not answer after every retry, or failed for good. */
  | { kind: "failed" }
  /** The place in the queue is gone; joining again starts at the back. */
  | { kind: "lost" }
  | { kind: "waiting"; entry: WaitingRoomEntry; connection: WaitingRoomConnection }
  | { kind: "admitted"; entry: WaitingRoomEntry }
  | { kind: "closed"; entry: WaitingRoomEntry };

export interface WaitingRoom {
  view: WaitingRoomView;
  /** Last entry received, kept after a failure so the event and session stay on screen. */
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
 * @param isDisconnected offline, paused or failing polls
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

/**
 * Virtual waiting room of one session: joins the gateway queue, polls the position every
 * `WAITING_ROOM_POLL_MS` and moves to booking step 1 once admitted.
 * - Only one tab of the browser polls (Web Locks); the others report `otherTab`.
 * - The entry id is kept per tab, so a dropped connection or a reload resumes the same place;
 *   transient failures are retried with backoff while the last position stays on screen.
 * @param sessionId `event_sessions` id from the URL
 */
export function useWaitingRoom(sessionId: string): WaitingRoom {
  const locale = useLocale();
  const router = useRouter();
  const isOnline = useOnlineStatus();
  const lock = useTabLock(`tickeasy-waiting-room:${sessionId}`);

  const query = useQuery({
    queryKey: QUERY_KEYS.waitingRoom(sessionId, locale),
    queryFn: async ({ signal }) => {
      const storedId = readWaitingRoomEntryId(sessionId);
      try {
        const entry = storedId
          ? await fetchWaitingRoomEntry({ entryId: storedId, locale, signal })
          : await joinWaitingRoom({ sessionId, locale, signal });
        if (entry.status === "WAITING") rememberWaitingRoomEntryId(sessionId, entry.id);
        else forgetWaitingRoomEntryId(sessionId);
        return entry;
      } catch (error) {
        if (isApiError(error) && error.code === API_ERROR_CODES.waitingRoomEntryExpired) {
          forgetWaitingRoomEntryId(sessionId);
        }
        throw error;
      }
    },
    enabled: lock.state === "held",
    refetchInterval: (current) =>
      current.state.status !== "error" && current.state.data?.status === "WAITING"
        ? WAITING_ROOM_POLL_MS
        : false,
    // Buyers switch apps while they wait; the position must keep moving in a hidden tab.
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: false,
    retry: (failureCount, error) => isTransientError(error) && failureCount < WAITING_ROOM_MAX_RETRIES,
    retryDelay: (attempt) => Math.min(1_000 * 2 ** attempt, WAITING_ROOM_RETRY_MAX_DELAY_MS),
    // A cached position from an earlier visit would be wrong; always start from the gateway.
    gcTime: 0,
  });

  const isReconnecting =
    !isOnline || query.fetchStatus === "paused" || (query.status !== "error" && query.failureCount > 0);
  const connection = useConnectionPhase(isReconnecting, query.isFetching);

  let view: WaitingRoomView;
  if (lock.state === "pending") view = { kind: "checking" };
  else if (lock.state === "heldElsewhere") view = { kind: "otherTab" };
  else if (query.status === "error") {
    const { error } = query;
    if (getSessionEndReason(error)) view = { kind: "checking" };
    else if (isApiError(error) && error.code === API_ERROR_CODES.waitingRoomEntryExpired) view = { kind: "lost" };
    else if (isApiError(error) && error.code === API_ERROR_CODES.sessionNotFound) view = { kind: "notFound" };
    else view = { kind: "failed" };
  } else if (!query.data) view = { kind: "joining", isReconnecting };
  else if (query.data.status === "ADMITTED") view = { kind: "admitted", entry: query.data };
  else if (query.data.status === "WAITING") {
    view = {
      kind: "waiting",
      entry: query.data,
      connection,
    };
  } else view = { kind: "closed", entry: query.data };

  const isAdmitted = view.kind === "admitted";
  useEffect(() => {
    // Replace, so Back from step 1 does not land in a queue that is already finished.
    if (isAdmitted) router.replace(bookingTicketsPath(sessionId));
  }, [isAdmitted, router, sessionId]);

  return {
    view,
    entry: query.data ?? null,
    updatedAt: query.dataUpdatedAt,
    isRefreshing: query.isFetching,
    retry: () => void query.refetch(),
    takeOver: lock.takeOver,
  };
}
