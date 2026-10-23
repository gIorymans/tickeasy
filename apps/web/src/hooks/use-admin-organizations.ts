"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  mockGetOrganization,
  mockListOrganizations,
  mockReassignRepresentative,
  mockRemoveDisplayContent,
  mockSuspendOrganization,
  mockUnsuspendOrganization,
  type OrganizationListQuery,
} from "@/mocks/admin-organizations.mock";
import type { OrganizationDetailDto, OrganizationDisplayField } from "@/types/admin";
import { QUERY_KEYS } from "./query-keys";
import { retryOnServerError } from "./use-org-membership";

/** One page of the organizations list (TASK 13.1). */
export function useOrganizations(query: OrganizationListQuery) {
  return useQuery({
    queryKey: QUERY_KEYS.adminOrganizations(JSON.stringify(query)),
    queryFn: async ({ signal }) => (await mockListOrganizations(query, signal)).data,
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}

/** Full organization record; `null` data means the id does not exist (TASK 13.2). */
export function useOrganization(id: string | null) {
  return useQuery<OrganizationDetailDto | null>({
    queryKey: QUERY_KEYS.adminOrganization(id ?? ""),
    queryFn: async ({ signal }) => (id ? (await mockGetOrganization(id, signal)).data : null),
    enabled: Boolean(id),
    retry: retryOnServerError,
  });
}

/** Refreshes the list, the record and its audit log after an action on organization `id`. */
function useOrganizationMutation<TInput>(run: (input: TInput) => Promise<unknown>, idOf: (input: TInput) => string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (_data, input) => {
      const id = idOf(input);
      void queryClient.invalidateQueries({ queryKey: ["admin", "organizations"] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminOrganization(id) });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(id) });
      // A display name takedown changes what the global search shows.
      void queryClient.invalidateQueries({ queryKey: ["admin", "search"] });
    },
  });
}

export function useSuspendOrganization() {
  return useOrganizationMutation(
    ({ id, reason }: { id: string; reason: string }) => mockSuspendOrganization(id, reason),
    (input) => input.id,
  );
}

export function useUnsuspendOrganization() {
  return useOrganizationMutation(
    ({ id, reason }: { id: string; reason: string }) => mockUnsuspendOrganization(id, reason),
    (input) => input.id,
  );
}

export function useReassignRepresentative() {
  return useOrganizationMutation(
    ({ id, accountId, note }: { id: string; accountId: string; note: string }) =>
      mockReassignRepresentative(id, accountId, note),
    (input) => input.id,
  );
}

export function useRemoveDisplayContent() {
  return useOrganizationMutation(
    ({ id, field, reason }: { id: string; field: OrganizationDisplayField; reason: string }) =>
      mockRemoveDisplayContent(id, field, reason),
    (input) => input.id,
  );
}
