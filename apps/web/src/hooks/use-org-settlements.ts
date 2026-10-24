"use client";

import { useQuery } from "@tanstack/react-query";
import { useOrgWorkspace } from "@/components/organization/org-workspace-context";
import { fetchOrgSettlement, fetchOrgSettlements, type SettlementReference } from "@/services/org-settlements-service";
import { retryOnServerError } from "./use-org-membership";

/** Includes membership and role in the cache identity to isolate financial data. */
export function useOrgSettlements() {
  const { membership, can } = useOrgWorkspace();
  return useQuery({
    queryKey: ["org-settlements", membership.organization.id, membership.membershipId, membership.role],
    queryFn: ({ signal }) => fetchOrgSettlements(signal),
    enabled: can("viewFinance"),
    retry: retryOnServerError,
  });
}

/** Finance access is checked again at the service boundary, including CSV downloads. */
export function useOrgSettlement(reference: SettlementReference) {
  const { membership, can } = useOrgWorkspace();
  return useQuery({
    queryKey: ["org-settlement", reference, membership.organization.id, membership.membershipId, membership.role],
    queryFn: ({ signal }) => fetchOrgSettlement(reference, signal),
    enabled: can("viewFinance"),
    retry: retryOnServerError,
  });
}
