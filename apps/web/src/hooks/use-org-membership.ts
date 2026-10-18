"use client";

import { useQuery } from "@tanstack/react-query";
import { isApiError } from "@/lib/api/api-error";
import { fetchCurrentMembership } from "@/services/org-workspace-service";
import { QUERY_KEYS } from "./query-keys";

/**
 * Retries transport and server failures only: a 4xx answer (no session, no permission,
 * membership changed) will not change by asking again.
 */
export function retryOnServerError(failureCount: number, error: unknown): boolean {
  if (isApiError(error) && error.status >= 400 && error.status < 500) return false;
  return failureCount < 2;
}

/** Membership of the signed-in account; `data` is null when the account belongs to no organization. */
export function useOrgMembership() {
  return useQuery({
    queryKey: QUERY_KEYS.orgMembership,
    queryFn: ({ signal }) => fetchCurrentMembership(signal),
    staleTime: 60_000,
    retry: retryOnServerError,
  });
}
