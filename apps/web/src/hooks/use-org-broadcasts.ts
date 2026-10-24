"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useOrgWorkspace } from "@/components/organization/org-workspace-context";
import { cancelOrgBroadcast, createOrgBroadcast, loadOrgBroadcasts } from "@/services/org-broadcast-service";
import type { BroadcastValues } from "@/types/org-broadcast";

/** Keep history mutations and estimates scoped to the current event and membership. */
export function useOrgBroadcasts(eventId: string) {
  const { membership } = useOrgWorkspace();
  const client = useQueryClient();
  const queryKey = ["org", "broadcasts", eventId, membership.membershipId, membership.role];
  const query = useQuery({ queryKey, queryFn: ({ signal }) => loadOrgBroadcasts(eventId, signal), retry: false });
  const refresh = () => client.invalidateQueries({ queryKey });
  const send = useMutation({ mutationFn: (values: BroadcastValues) => createOrgBroadcast(eventId, values), onSuccess: refresh });
  const cancel = useMutation({ mutationFn: (id: string) => cancelOrgBroadcast(eventId, id), onSuccess: refresh });
  return { query, send, cancel };
}
