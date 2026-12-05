"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchOrganization,
  fetchOrganizationCounts,
  fetchOrganizations,
  reactivateOrganization,
  reassignRepresentative,
  removeDisplayContent,
  suspendOrganization,
  type OrganizationListQuery,
} from "@/services/admin-organization-service";
import { isApiError } from "@/lib/api/api-error";
import { fetchOrganizationActivity, fetchOrganizationFigures } from "@/services/admin-organization-activity-service";
import type { OrganizationDetailDto, OrganizationDisplayField } from "@/types/admin";
import { QUERY_KEYS } from "./query-keys";
import { retryOnServerError } from "./use-org-membership";

/** How often a record whose Catalog step is still pending is read again. */
const SALES_SYNC_POLL_MS = 5_000;

/** One page of the organizations list (TASK 13.1). */
export function useOrganizations(query: OrganizationListQuery) {
  return useQuery({
    queryKey: QUERY_KEYS.adminOrganizations(JSON.stringify(query)),
    queryFn: ({ signal }) => fetchOrganizations(query, signal),
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}

/** Organizations per status tab under the search term; paging and tab changes do not refetch it. */
export function useOrganizationCounts(keyword: string) {
  return useQuery({
    queryKey: QUERY_KEYS.adminOrganizationCounts(keyword),
    queryFn: ({ signal }) => fetchOrganizationCounts(keyword, signal),
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}

/** Full organization record; `null` data means the id does not exist (TASK 13.2). */
export function useOrganization(id: string | null) {
  const activity = useQuery({
    queryKey: QUERY_KEYS.adminOrganizationActivity(id ?? ""),
    queryFn: ({ signal }) => fetchOrganizationActivity(id ?? "", signal),
    enabled: Boolean(id),
    retry: retryOnServerError,
  });
  const record = useQuery<OrganizationDetailDto | null>({
    queryKey: QUERY_KEYS.adminOrganization(id ?? ""),
    queryFn: ({ signal }) => (id ? fetchOrganization(id, signal) : null),
    enabled: Boolean(id),
    retry: retryOnServerError,
    // Catalog confirms a suspension or reactivation after Identity answered; follow it until then.
    refetchInterval: (query) =>
      query.state.data?.status_history.some((change) => change.sales_sync?.status === "PENDING")
        ? SALES_SYNC_POLL_MS
        : false,
  });
  // Identity's record shows as soon as it arrives; the other services fill their figures in after.
  const data = record.data && activity.data ? { ...record.data, ...activity.data } : record.data;
  return { ...record, data };
}

/** Events on sale and unpaid debt of every organization, for the list. */
export function useOrganizationFigures() {
  return useQuery({
    queryKey: QUERY_KEYS.adminOrganizationFigures,
    queryFn: ({ signal }) => fetchOrganizationFigures(signal),
    retry: retryOnServerError,
  });
}

/**
 * Refreshes the list, its counts, the record and its audit log after an action on organization
 * `id`. The record the action returns replaces the cached one, so the page shows it at once.
 */
function useOrganizationMutation<TInput>(
  run: (input: TInput) => Promise<OrganizationDetailDto>,
  idOf: (input: TInput) => string,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onError: (error, input) => {
      // A refusal for the state or a concurrent change means the cached record is stale.
      if (isApiError(error) && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminOrganization(idOf(input)) });
        void queryClient.invalidateQueries({ queryKey: ["admin", "organizations"] });
      }
    },
    onSuccess: (data, input) => {
      const id = idOf(input);
      queryClient.setQueryData(QUERY_KEYS.adminOrganization(id), data);
      void queryClient.invalidateQueries({ queryKey: ["admin", "organizations"] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(id) });
      // A display name takedown or a representative change alters what the global search shows.
      void queryClient.invalidateQueries({ queryKey: ["admin", "search"] });
      // The suspended organization's members now read as locked out on the users screen.
      void queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "user"] });
    },
  });
}

export function useSuspendOrganization() {
  return useOrganizationMutation(
    ({ id, reason }: { id: string; reason: string }) => suspendOrganization(id, reason),
    (input) => input.id,
  );
}

export function useUnsuspendOrganization() {
  return useOrganizationMutation(
    ({ id, reason }: { id: string; reason: string }) => reactivateOrganization(id, reason),
    (input) => input.id,
  );
}

export function useReassignRepresentative() {
  return useOrganizationMutation(
    ({ id, accountId, note }: { id: string; accountId: string; note: string }) =>
      reassignRepresentative(id, accountId, note),
    (input) => input.id,
  );
}

export function useRemoveDisplayContent() {
  return useOrganizationMutation(
    ({ id, field, reason }: { id: string; field: OrganizationDisplayField; reason: string }) =>
      removeDisplayContent(id, field, reason),
    (input) => input.id,
  );
}

/** Largest page Identity answers; enough for a filter dropdown. */
const FILTER_OPTIONS_SIZE = 100;

/** Approved organizations by name, for the organizer filter of the finance queues. */
export function useOrganizationFilterOptions() {
  const query = useOrganizations({ status: "ACTIVE", sort: "legalName", direction: "asc", page: 1, pageSize: FILTER_OPTIONS_SIZE });
  return query.data?.items.map((organization) => ({ id: organization.id, name: organization.legal_name })) ?? [];
}
