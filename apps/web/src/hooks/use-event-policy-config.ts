"use client";

import { useQuery } from "@tanstack/react-query";
import { useOrgWorkspace } from "@/components/organization/org-workspace-context";
import { fetchEventPolicyConfig } from "@/services/event-policy-service";
import { QUERY_KEYS } from "./query-keys";

/**
 * Role-scoped configuration cache shared by the creator and its policy editor. It lives under the
 * organization key, so saving the ticket classes refreshes the fee preview.
 */
export function useEventPolicyConfig(eventId: string) {
  const { can, membership } = useOrgWorkspace();
  const finance = can("viewFinance");
  return useQuery({
    queryKey: [...QUERY_KEYS.org, "event-policy-config", membership.organization.id, eventId, finance],
    queryFn: ({ signal }) => fetchEventPolicyConfig(eventId, finance, signal),
    retry: false,
  });
}
