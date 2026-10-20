"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect } from "react";
import { waitingRoomPath } from "@/config/routes";
import { useRouter } from "@/i18n/navigation";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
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
    queryFn: ({ signal }) => fetchSessionBooking({ sessionId, locale, signal }),
    retry: (failureCount, error) => isTransientBookingError(error) && failureCount < 2,
  });

  const needsAdmission = isApiError(query.error) && query.error.code === API_ERROR_CODES.admissionRequired;
  useEffect(() => {
    // Replace, so Back from the queue does not return to a step the buyer cannot open.
    if (needsAdmission) router.replace(waitingRoomPath(sessionId));
  }, [needsAdmission, router, sessionId]);

  return query;
}
