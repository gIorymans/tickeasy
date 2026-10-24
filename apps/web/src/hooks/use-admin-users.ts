"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { mockGetUser, mockListUsers, mockLockUser, mockUnlockUser, type UserListQuery } from "@/mocks/admin-users.mock";
import type { UserDetailDto } from "@/types/admin";
import { QUERY_KEYS } from "./query-keys";
import { retryOnServerError } from "./use-org-membership";

/** One page of the users list (TASK 14.1). */
export function useUsers(query: UserListQuery) {
  return useQuery({
    queryKey: QUERY_KEYS.adminUsers(JSON.stringify(query)),
    queryFn: async ({ signal }) => (await mockListUsers(query, signal)).data,
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}

/** Full account record; `null` data means the id does not exist (TASK 14.2). */
export function useUser(id: string | null) {
  return useQuery<UserDetailDto | null>({
    queryKey: QUERY_KEYS.adminUser(id ?? ""),
    queryFn: async ({ signal }) => (id ? (await mockGetUser(id, signal)).data : null),
    enabled: Boolean(id),
    retry: retryOnServerError,
  });
}

/** Locks or unlocks account `id`, then refreshes the list, the record, its log and the search. */
function useAccountStatusMutation(run: (id: string, reason: string) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => run(id, reason),
    onSuccess: (_data, { id }) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminUser(id) });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(id) });
      void queryClient.invalidateQueries({ queryKey: ["admin", "search"] });
    },
  });
}

export function useLockUser() {
  return useAccountStatusMutation(mockLockUser);
}

export function useUnlockUser() {
  return useAccountStatusMutation(mockUnlockUser);
}
