"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { fetchOrgEvent } from "@/services/org-workspace-service";
import { QUERY_KEYS } from "./query-keys";
import { retryOnServerError } from "./use-org-membership";

/**
 * One event of the current organization, shared by the event header and every tab.
 * @param eventId catalog `events` id from the URL
 */
export function useOrgEvent(eventId: string) {
  const locale = useLocale();
  return useQuery({
    queryKey: QUERY_KEYS.orgEvent(eventId, locale),
    queryFn: ({ signal }) => fetchOrgEvent(eventId, locale, signal),
    staleTime: 30_000,
    retry: retryOnServerError,
  });
}
