"use client";

import { useQuery } from "@tanstack/react-query";
import { useOrgWorkspace } from "@/components/organization/org-workspace-context";
import { fetchOrgEventOverview } from "@/services/org-event-overview-service";
import { retryOnServerError } from "./use-org-membership";

/** Polls the read model, including when a scheduled check-in window opens while the tab stays visible. */
export function useOrgEventOverview(eventId: string) {
  const { membership } = useOrgWorkspace();
  return useQuery({

    queryKey: [
      "org-event-overview",
      eventId,
      membership.membershipId,
      membership.role
    ],

    queryFn: ({ signal }) => fetchOrgEventOverview(eventId, signal),

    refetchInterval: (query) => query.state.data ? 5_000 : false,

    retry: retryOnServerError,
  });
}
