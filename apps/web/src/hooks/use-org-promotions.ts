"use client";
import { useQuery } from "@tanstack/react-query";
import { useOrgWorkspace } from "@/components/organization/org-workspace-context";
import { loadOrgPromotions } from "@/services/org-promotions-service";

/** Include membership in the key so restricted fee fields cannot survive a role change. */
export function useOrgPromotions(eventId: string) {
  const { membership } = useOrgWorkspace();
  return useQuery({ queryKey: ["org", "promotions", eventId, membership.membershipId, membership.role], queryFn: ({ signal }) => loadOrgPromotions(eventId, signal), retry: false });
}
