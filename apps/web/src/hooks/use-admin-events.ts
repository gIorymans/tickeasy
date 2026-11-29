"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { listAdminEvents, type AdminEventListQuery } from "@/services/admin-events-service";
import { QUERY_KEYS } from "./query-keys";
import { retryOnServerError } from "./use-org-membership";

/** One page of published events in one sale state; the previous page stays shown while the next loads. */
export function useAdminEvents(query: AdminEventListQuery) {
  return useQuery({
    queryKey: QUERY_KEYS.adminEvents(JSON.stringify(query)),
    queryFn: ({ signal }) => listAdminEvents(query, signal),
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}
