"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect } from "react";
import { waitingRoomPath } from "@/config/routes";
import { useRouter } from "@/i18n/navigation";
import { isApiError } from "@/lib/api/api-error";
import { isAdmissionRequired, withInstantAdmission } from "@/lib/waiting-room/instant-admission";
import { fetchSessionBooking } from "@/services/booking-service";
import { QUERY_KEYS } from "./query-keys";

/** Gateway answers worth retrying: no response at all, or the gateway is overloaded. */
const TRANSIENT_STATUSES: ReadonlySet<number> = new Set([0, 502, 503, 504]);

export function isTransientBookingError(error: unknown): boolean {
  return isApiError(error) && TRANSIENT_STATUSES.has(error.status);
}

/**
 * Booking context of one session (classes, inventory, seat map, account limit, active hold).
 * A buyer who reaches step 1 of a waiting room event without an admission is sent to the queue.
 * @param sessionId `event_sessions` id from the URL
 */
export function useSessionBooking(sessionId: string) {
  const locale = useLocale();
  const router = useRouter();

  const query = useQuery({
    queryKey: QUERY_KEYS.bookingContext(sessionId, locale),
    // A buyer without a pass who would not have to wait gets one here, so step 1 loads without a
    // detour through the waiting room.
    queryFn: ({ signal }) =>
      withInstantAdmission(sessionId, () => fetchSessionBooking({ sessionId, locale, signal })),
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
