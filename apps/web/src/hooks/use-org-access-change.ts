"use client";

import { useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import type { OrgMembership } from "@/types/organization";
import { QUERY_KEYS } from "./query-keys";

export type OrgAccessChange = "roleChanged" | "removed";

function toAccessChange(error: unknown): OrgAccessChange | null {
  if (!isApiError(error)) return null;
  if (error.code === API_ERROR_CODES.orgRoleChanged) return "roleChanged";
  if (error.code === API_ERROR_CODES.orgMembershipRevoked) return "removed";
  return null;
}

/** Role and representative flag; null when the account is no longer a member. */
function membershipKeyOf(membership: OrgMembership | null | undefined): string | null | undefined {
  if (membership === undefined) return undefined;
  return membership ? `${membership.role}:${membership.isRepresentative}` : null;
}

/**
 * Detects that the member was removed from the organization or that their role changed after
 * the page loaded (business rule 5.3), on their next action:
 * - any workspace call answered with `ORG_ROLE_CHANGED` or `ORG_MEMBERSHIP_REVOKED`;
 * - a page change, which re-reads the membership and compares it with the one seen before.
 * The membership is reloaded first, so navigation and permissions follow the new role, then the
 * other workspace queries are refetched under it.
 * @param membershipQuery result of `useOrgMembership`
 * @param pathname locale-free current path
 */
export function useOrgAccessChange(
  membershipQuery: UseQueryResult<OrgMembership | null, unknown>,
  pathname: string,
) {
  const queryClient = useQueryClient();
  const [accessChange, setAccessChange] = useState<OrgAccessChange | null>(null);
  const isReloading = useRef(false);
  const { data: membership, refetch } = membershipQuery;

  // Every page change re-checks the membership.
  const lastPathname = useRef(pathname);
  useEffect(() => {
    if (lastPathname.current === pathname) return;
    lastPathname.current = pathname;
    void refetch();
  }, [pathname, refetch]);

  // Compare with the membership seen on the previous render (no effect needed for the notice).
  const membershipKey = membershipKeyOf(membership);
  const [seenKey, setSeenKey] = useState(membershipKey);
  if (membershipKey !== undefined && membershipKey !== seenKey) {
    if (seenKey !== undefined) setAccessChange(membershipKey === null ? "removed" : "roleChanged");
    setSeenKey(membershipKey);
  }

  // Data loaded under the previous role may hold fields or events the new role may not see.
  const refetchedKey = useRef(membershipKey);
  useEffect(() => {
    if (membershipKey === undefined || refetchedKey.current === membershipKey) return;
    const isFirstLoad = refetchedKey.current === undefined;
    refetchedKey.current = membershipKey;
    if (isFirstLoad) return;
    void queryClient.invalidateQueries({
      queryKey: QUERY_KEYS.org,
      predicate: (query) => query.queryKey[1] !== QUERY_KEYS.orgMembership[1],
    });
  }, [membershipKey, queryClient]);

  // A call rejected because the membership changed: reload the membership, which triggers the
  // comparison above and the refetch of the other queries.
  useEffect(() => {
    const handle = (error: unknown) => {
      const change = toAccessChange(error);
      if (!change || isReloading.current) return;
      isReloading.current = true;
      setAccessChange(change);
      void queryClient.refetchQueries({ queryKey: QUERY_KEYS.orgMembership }).finally(() => {
        isReloading.current = false;
      });
    };

    const unsubscribeQueries = queryClient.getQueryCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "error") handle(event.action.error);
    });
    const unsubscribeMutations = queryClient.getMutationCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "error") handle(event.action.error);
    });
    return () => {
      unsubscribeQueries();
      unsubscribeMutations();
    };
  }, [queryClient]);

  const dismissAccessChange = useCallback(() => setAccessChange(null), []);
  return { accessChange, dismissAccessChange };
}
