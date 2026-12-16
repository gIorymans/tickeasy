"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect } from "react";
import { waitingRoomPath } from "@/config/routes";
import { useRouter } from "@/i18n/navigation";
import { isApiError } from "@/lib/api/api-error";
import { isAdmissionRequired, tryInstantAdmission } from "@/lib/waiting-room/instant-admission";
import { fetchSessionBooking } from "@/services/booking-service";
import { useBookingStore } from "@/stores/booking-store";
import type { SessionBooking } from "@/types/booking";
import { QUERY_KEYS } from "./query-keys";

/** Gateway answers worth retrying: no response at all, or the gateway is overloaded. */
const TRANSIENT_STATUSES: ReadonlySet<number> = new Set([0, 502, 503, 504]);

export function isTransientBookingError(error: unknown): boolean {
  return isApiError(error) && TRANSIENT_STATUSES.has(error.status);
}

/** Whether the buyer holds tickets of the session that have not expired yet. */
function holdsSession(sessionId: string): boolean {
  const hold = useBookingStore.getState().reservation;
  return hold?.sessionId === sessionId && Date.parse(hold.expiresAt) > Date.now();
}

/**
 * Booking context of one session (classes, inventory, seat map, account limit, active hold).
 * A buyer who reaches step 1 of a waiting room event without an admission is sent to the queue.
 * @param sessionId `event_sessions` id from the URL
 */
export function useSessionBooking(sessionId: string) {
  const locale = useLocale();
  const router = useRouter();
  const queryClient = useQueryClient();
  const queryKey = QUERY_KEYS.bookingContext(sessionId, locale);

  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const load = () => fetchSessionBooking({ sessionId, locale, signal });
      try {
        return await load();
      } catch (error) {
        if (!isAdmissionRequired(error)) throw error;
        // The gateway consumes the queue pass with the first successful hold, so refreshing step 1
        // (hidden behind steps 2 and 3, or on window focus) is refused from then on. Queueing again
        // would pull a buyer who already holds tickets back into the waiting room: keep the context
        // step 1 already loaded while the hold lasts.
        const loaded = queryClient.getQueryData<SessionBooking>(queryKey);
        if (loaded && holdsSession(sessionId)) return loaded;
        // A buyer without a pass who would not have to wait gets one here, so step 1 loads without
        // a detour through the waiting room.
        if (!(await tryInstantAdmission(sessionId))) throw error;
        return load();
      }
    },
    retry: (failureCount, error) => isTransientBookingError(error) && failureCount < 2,
  });

  // With cacheComponents this page stays mounted (hidden) after leaving for the queue and keeps
  // the old 403; only act on it once the refetch on showing the page again has settled.
  const needsAdmission = !query.isFetching && isAdmissionRequired(query.error);
  useEffect(() => {
    // Replace, so Back from the queue does not return to a step the buyer cannot open.
    if (needsAdmission) router.replace(waitingRoomPath(sessionId));
  }, [needsAdmission, router, sessionId]);

  return query;
}
