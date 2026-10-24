"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useOrgWorkspace } from "@/components/organization/org-workspace-context";
import { fetchOrgProfile, saveOrgDisplay } from "@/services/org-profile-service";
import { QUERY_KEYS } from "./query-keys";
import { retryOnServerError } from "./use-org-membership";

/** Isolate private profile projections by organization, membership and representative privilege. */
export function useOrgProfile() {
  const { membership, can } = useOrgWorkspace();
  const client = useQueryClient();
  const key = ["org", "profile", membership.organization.id, membership.membershipId, membership.isRepresentative];
  const query = useQuery({ queryKey: key, queryFn: ({ signal }) => fetchOrgProfile(signal), enabled: can("viewOrganizationProfile"), retry: retryOnServerError, refetchInterval: 15_000 });
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: ["org", "profile"] });
    await client.invalidateQueries({ queryKey: QUERY_KEYS.orgMembership });
    await client.invalidateQueries({ queryKey: ["org-staff"] });
  };
  const save = useMutation({ mutationFn: saveOrgDisplay, onSuccess: refresh });
  return { query, save, refresh };
}
