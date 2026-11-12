"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchAuditLog } from "@/services/admin-audit-service";
import {
  decideEventReview,
  decideLegalChange,
  decideOrganizerApplication,
  fetchEventReview,
  fetchEventReviews,
  fetchLegalChange,
  fetchLegalChanges,
  fetchOrganizerApplication,
  fetchOrganizerApplications,
  fetchSystemParameters,
  removeEventBanner,
  removeEventDescription,
  type ApplicationDecision,
  type ApplicationListQuery,
  type EventReviewListQuery,
  type LegalChangeListQuery,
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

/** One page of the legal change requests queue (TASK 06). */
export function useLegalChanges(query: LegalChangeListQuery) {
  return useQuery({
    queryKey: QUERY_KEYS.adminLegalChanges(JSON.stringify(query)),
    queryFn: ({ signal }) => fetchLegalChanges(query, signal),
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}

/** Single legal change request detail for the review screen. */
export function useLegalChange(id: string | null) {
  return useQuery({
    queryKey: QUERY_KEYS.adminLegalChange(id ?? ""),
    queryFn: ({ signal }) => fetchLegalChange(id ?? "", signal),
    enabled: id !== null,
    retry: retryOnServerError,
  });
}

/** Records a decision on a legal change request (claim, release, approve, requestInfo, reject). */
export function useDecideLegalChange() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: ApplicationDecision }) =>
      decideLegalChange(id, decision),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "legal-changes"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "legal-change", variables.id] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(variables.id) });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminQueueCounts });
    },
  });
}

/** Audit log of a record, newest first. */
export function useAuditLog(recordId: string) {
  return useQuery({
    queryKey: QUERY_KEYS.adminAuditLog(recordId),
    queryFn: ({ signal }) => fetchAuditLog(recordId, signal),
    retry: retryOnServerError,
  });
}

/** One page of the event reviews queue (TASK 07). */
export function useEventReviews(query: EventReviewListQuery) {
  return useQuery({
    queryKey: QUERY_KEYS.adminEventReviews(JSON.stringify(query)),
    queryFn: ({ signal }) => fetchEventReviews(query, signal),
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}

/** Single event review detail for the quick-look drawer or review screen. */
export function useEventReview(id: string | null) {
  return useQuery({
    queryKey: QUERY_KEYS.adminEventReview(id ?? ""),
    queryFn: ({ signal }) => fetchEventReview(id ?? "", signal),
    enabled: id !== null,
    retry: retryOnServerError,
  });
}

/** Records a decision on an event review (claim, release, approve, reject). */
export function useDecideEventReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: ApplicationDecision }) =>
      decideEventReview(id, decision),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-reviews"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-review", variables.id] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(variables.id) });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminQueueCounts });
    },
  });
}

/** Removes event banner due to violation (TASK 09). */
export function useRemoveEventBanner() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      removeEventBanner(id, reason),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-reviews"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-review", variables.id] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(variables.id) });
    },
  });
}

/** Removes event description due to violation (TASK 09). */
export function useRemoveEventDescription() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      removeEventDescription(id, reason),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-reviews"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-review", variables.id] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(variables.id) });
    },
  });
}
