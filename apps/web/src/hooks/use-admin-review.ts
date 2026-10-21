"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  decideOrganizerApplication,
  fetchAuditLog,
  type ApplicationDecision,
  fetchOrganizerApplication,
  fetchOrganizerApplications,
  fetchSystemParameters,
  type ApplicationListQuery,
} from "@/services/admin-review-service";
import { retryOnServerError } from "./use-org-membership";
import { QUERY_KEYS } from "./query-keys";

/** System parameters (SLA thresholds); they change rarely, so they stay fresh for 10 minutes. */
export function useSystemParameters() {
  return useQuery({
    queryKey: QUERY_KEYS.adminSystemParameters,
    queryFn: ({ signal }) => fetchSystemParameters(signal),
    staleTime: 10 * 60_000,
    retry: retryOnServerError,
  });
}

/** One page of the organizer application queue; the previous page stays shown while the next loads. */
export function useOrganizerApplications(query: ApplicationListQuery) {
  return useQuery({
    queryKey: QUERY_KEYS.adminApplications(JSON.stringify(query)),
    queryFn: ({ signal }) => fetchOrganizerApplications(query, signal),
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}

/** One application for the quick-look drawer; idle while no id is given. */
export function useOrganizerApplication(id: string | null) {
  return useQuery({
    queryKey: QUERY_KEYS.adminApplication(id ?? ""),
    queryFn: ({ signal }) => fetchOrganizerApplication(id ?? "", signal),
    enabled: id !== null,
    retry: retryOnServerError,
  });
}

/** Audit log of a record, newest first. */
/** Records a decision on an organizer application (claim, release, approve, requestInfo, reject). */
export function useDecideOrganizerApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: ApplicationDecision }) =>
      decideOrganizerApplication(id, decision),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "organizer-applications"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "organizer-application", variables.id] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(variables.id) });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminQueueCounts });
    },
  });
}

export function useAuditLog(recordId: string) {
  return useQuery({
    queryKey: QUERY_KEYS.adminAuditLog(recordId),
    queryFn: ({ signal }) => fetchAuditLog(recordId, signal),
    retry: retryOnServerError,
  });
}
