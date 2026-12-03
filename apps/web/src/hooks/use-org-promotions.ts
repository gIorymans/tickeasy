"use client";
import { useQuery } from "@tanstack/react-query";
import { useOrgWorkspace } from "@/components/organization/org-workspace-context";
import { loadOrgPromotions, loadOrgVoucher } from "@/services/org-promotions-service";

/** Include membership in the key so restricted fee fields cannot survive a role change. */
export function useOrgPromotions(eventId: string) {
  const { membership, can } = useOrgWorkspace();
  const canViewFinance = can("viewFinance");
  return useQuery({ queryKey: ["org", "promotions", eventId, membership.membershipId, membership.role], queryFn: ({ signal }) => loadOrgPromotions(eventId, canViewFinance, signal), retry: false });
}

/** One voucher read fresh for the edit route; disabled on the create route (no id). */
export function useOrgVoucher(eventId: string, voucherId: string | null) {
  return useQuery({
    queryKey: ["org", "promotions", eventId, "voucher", voucherId],
    queryFn: ({ signal }) => loadOrgVoucher(eventId, voucherId ?? "", signal),
    enabled: voucherId !== null,
    retry: false,
    staleTime: 0,
  });
}
