"use client";

import { useQuery } from "@tanstack/react-query";
import {
  fetchInboxEvents,
  fetchInboxOrganizers,
  fetchInboxSettlements,
} from "@/services/admin-inbox-service";
import { QUERY_KEYS } from "./query-keys";
import { retryOnServerError } from "./use-org-membership";

/** Pending organizer applications & legal change requests for the admin inbox. */
export function useInboxOrganizers() {
  return useQuery({
    queryKey: QUERY_KEYS.adminInboxOrganizers,
    queryFn: ({ signal }) => fetchInboxOrganizers(signal),
    retry: retryOnServerError,
  });
}

/** Pending event submissions & event change requests for the admin inbox. */
export function useInboxEvents() {
  return useQuery({
    queryKey: QUERY_KEYS.adminInboxEvents,
    queryFn: ({ signal }) => fetchInboxEvents(signal),
    retry: retryOnServerError,
  });
}

/** Actionable settlements (CALCULATED, ON_HOLD, APPROVED, PARTIALLY_PAID) for the admin inbox. */
export function useInboxSettlements() {
  return useQuery({
    queryKey: QUERY_KEYS.adminInboxSettlements,
    queryFn: ({ signal }) => fetchInboxSettlements(signal),
    retry: retryOnServerError,
  });
}
