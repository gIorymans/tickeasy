"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchUser, fetchUsers, lockUser, unlockUser, type UserListQuery } from "@/services/admin-account-service";
import { isApiError } from "@/lib/api/api-error";
import type { UserDetailDto } from "@/types/admin";
import { QUERY_KEYS } from "./query-keys";
import { retryOnServerError } from "./use-org-membership";

/** One page of the users list (TASK 14.1), with the counts of the status tabs. */
export function useUsers(query: UserListQuery) {
  return useQuery({
    queryKey: QUERY_KEYS.adminUsers(JSON.stringify(query)),
    queryFn: ({ signal }) => fetchUsers(query, signal),
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}

/** Full account record; `null` data means the id does not exist (TASK 14.2). */
export function useUser(id: string | null) {
  return useQuery<UserDetailDto | null>({
    queryKey: QUERY_KEYS.adminUser(id ?? ""),
    queryFn: ({ signal }) => (id ? fetchUser(id, signal) : null),
    enabled: Boolean(id),
    retry: retryOnServerError,
  });
}

/** Locks or unlocks account `id`, then refreshes the list, the record, its log and the search. */
function useAccountStatusMutation(run: (id: string, reason: string) => Promise<UserDetailDto>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => run(id, reason),
    onError: (error, { id }) => {
      // A refusal for the state means the cached record is stale.
      if (isApiError(error) && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminUser(id) });
        void queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      }
    },
    onSuccess: (data, { id }) => {
      queryClient.setQueryData(QUERY_KEYS.adminUser(id), data);
      void queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(id) });
      void queryClient.invalidateQueries({ queryKey: ["admin", "search"] });
      // A locked representative or manager changes the member lists of organizations.
      void queryClient.invalidateQueries({ queryKey: ["admin", "organization"] });
    },
  });
}

export function useLockUser() {
  return useAccountStatusMutation(lockUser);
}

export function useUnlockUser() {
  return useAccountStatusMutation(unlockUser);
}
