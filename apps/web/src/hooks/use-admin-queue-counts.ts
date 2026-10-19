"use client";

import { useQuery } from "@tanstack/react-query";
import { ADMIN_QUEUE_COUNTS_REFRESH_MS } from "@/config/api";
import { fetchAdminQueueCounts } from "@/services/admin-service";
import { retryOnServerError } from "./use-org-membership";
import { QUERY_KEYS } from "./query-keys";

/** Pending and overdue counts of the review queues, refreshed periodically for the sidebar. */
export function useAdminQueueCounts() {
  return useQuery({
    queryKey: QUERY_KEYS.adminQueueCounts,
    queryFn: ({ signal }) => fetchAdminQueueCounts(signal),
    refetchInterval: ADMIN_QUEUE_COUNTS_REFRESH_MS,
    retry: retryOnServerError,
  });
}
