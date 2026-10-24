"use client";

import { useQuery } from "@tanstack/react-query";
import { useOrgWorkspace } from "@/components/organization/org-workspace-context";
import { fetchEventPolicyConfig } from "@/services/event-policy-service";

/** Role-scoped configuration cache shared by the creator and its policy editor. */
export function useEventPolicyConfig() {
  const { can, membership } = useOrgWorkspace();
  const finance = can("viewFinance");
  return useQuery({
    queryKey: ["event-policy-config", membership.organization.id, finance],
    queryFn: ({ signal }) => fetchEventPolicyConfig(finance, signal),
    retry: false,
  });
}
