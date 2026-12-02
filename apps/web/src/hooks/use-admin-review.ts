"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchAuditLog } from "@/services/admin-audit-service";
import { fetchEventInbox, fetchOrganizerInbox, fetchSettlementInbox } from "@/services/admin-inbox-service";
import {
  decideOrganizerApplication,
  fetchOrganizerApplication,
  fetchOrganizerApplicationCounts,
  fetchOrganizerApplications,
  type ApplicationListFilters,
  type ApplicationListQuery,
  type OrganizerApplicationDecision,
} from "@/services/admin-organizer-application-service";
import {
  decideLegalChange,
  fetchLegalChange,
  fetchLegalChangeCounts,
  fetchLegalChanges,
  type LegalChangeDecision,
  type LegalChangeListFilters,
  type LegalChangeListQuery,
} from "@/services/admin-legal-change-service";
import {
  approveAdminEventChangeRequest,
  claimAdminEventChangeRequest,
  decideEventReview,
  fetchAdminEventChangeRequest,
  fetchAdminEventChangeRequests,
  fetchEventReview,
  fetchEventReviews,
  fetchEventReviewSlaBusinessDays,
  fetchSystemParameters,
  pauseAdminEventSales,
  rejectAdminEventChangeRequest,
  removeAdminEventContent,
  removeEventBanner,
  removeEventDescription,
  resumeAdminEventSales,
  type ApplicationDecision,
  type EventReviewListQuery,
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

/** Event review SLA in business days from Catalog's `operations` system parameters. */
export function useEventReviewSlaBusinessDays() {
  return useQuery({
    queryKey: ["admin", "system-parameters", "operations", "event-review-sla"],
    queryFn: ({ signal }) => fetchEventReviewSlaBusinessDays(signal),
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

/** Open applications and legal changes for the admin inbox, nearest SLA deadline first. */
export function useOrganizerInbox() {
  return useQuery({
    queryKey: QUERY_KEYS.adminOrganizerInbox,
    queryFn: ({ signal }) => fetchOrganizerInbox(signal),
    retry: retryOnServerError,
  });
}

/** Submitted events for the admin inbox, nearest performance first. */
export function useEventInbox() {
  return useQuery({
    queryKey: QUERY_KEYS.adminEventInbox,
    queryFn: ({ signal }) => fetchEventInbox(signal),
    retry: retryOnServerError,
  });
}

/** Open settlements for the admin inbox, nearest payout deadline first. */
export function useSettlementInbox() {
  return useQuery({
    queryKey: QUERY_KEYS.adminSettlementInbox,
    queryFn: ({ signal }) => fetchSettlementInbox(signal),
    retry: retryOnServerError,
  });
}

/** Applications per queue tab under the current filters. */
export function useOrganizerApplicationCounts(filters: ApplicationListFilters) {
  return useQuery({
    queryKey: QUERY_KEYS.adminApplicationCounts(JSON.stringify(filters)),
    queryFn: ({ signal }) => fetchOrganizerApplicationCounts(filters, signal),
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}

/** One application for the review screen; idle while no id is given. */
export function useOrganizerApplication(id: string | null) {
  return useQuery({
    queryKey: QUERY_KEYS.adminApplication(id ?? ""),
    queryFn: ({ signal }) => fetchOrganizerApplication(id ?? "", signal),
    enabled: id !== null,
    retry: retryOnServerError,
  });
}

/**
 * Records a decision on an organizer application (claim, release, approve, requestInfo, reject).
 * Refreshes the queue, the tab counts, the record, its audit log and the sidebar counts, also after
 * a refusal: a 409 means someone else changed the record.
 */
export function useDecideOrganizerApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: OrganizerApplicationDecision }) =>
      decideOrganizerApplication(id, decision),
    onSettled: (_data, _error, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "organizer-applications"] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminApplication(variables.id) });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(variables.id) });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminQueueCounts });
    },
  });
}

/** One page of the legal change queue (TASK 06); the previous page stays shown while the next loads. */
export function useLegalChanges(query: LegalChangeListQuery) {
  return useQuery({
    queryKey: QUERY_KEYS.adminLegalChanges(JSON.stringify(query)),
    queryFn: ({ signal }) => fetchLegalChanges(query, signal),
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}

/** Legal change requests per queue tab under the current filters. */
export function useLegalChangeCounts(filters: LegalChangeListFilters) {
  return useQuery({
    queryKey: QUERY_KEYS.adminLegalChangeCounts(JSON.stringify(filters)),
    queryFn: ({ signal }) => fetchLegalChangeCounts(filters, signal),
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}

/** One legal change request for the review screen; idle while no id is given. */
export function useLegalChange(id: string | null) {
  return useQuery({
    queryKey: QUERY_KEYS.adminLegalChange(id ?? ""),
    queryFn: ({ signal }) => fetchLegalChange(id ?? "", signal),
    enabled: id !== null,
    retry: retryOnServerError,
  });
}

/**
 * Records a decision on a legal change request (claim, release, approve, requestInfo, reject).
 * Refreshes the queue, the tab counts, the record, its audit log and the sidebar counts, also after
 * a refusal: a 409 means someone else changed the record.
 */
export function useDecideLegalChange() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: LegalChangeDecision }) => decideLegalChange(id, decision),
    onSettled: (_data, _error, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "legal-changes"] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminOrganizerInbox });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminLegalChange(variables.id) });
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
    onSettled: (_data, _error, variables) => {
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

/** Lists event change requests for admin (API 14). */
export function useAdminEventChangeRequests(query: {
  status?: string;
  assignedToMe?: boolean;
  eventId?: string;
  page?: number;
  size?: number;
}) {
  return useQuery({
    queryKey: ["admin", "event-change-requests", JSON.stringify(query)],
    queryFn: ({ signal }) => fetchAdminEventChangeRequests(query, signal),
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}

/** Retrieves single event change request detail for admin (API 15). */
export function useAdminEventChangeRequest(requestId: string | null) {
  return useQuery({
    queryKey: ["admin", "event-change-request", requestId ?? ""],
    queryFn: ({ signal }) => fetchAdminEventChangeRequest(requestId ?? "", signal),
    enabled: Boolean(requestId),
    retry: retryOnServerError,
  });
}

/** Claims an event change request for admin (API 16). */
export function useClaimAdminEventChangeRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) => claimAdminEventChangeRequest(requestId),
    onSuccess: (_data, requestId) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-reviews"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-change-requests"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-review", requestId] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-change-request", requestId] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminQueueCounts });
    },
  });
}

/** Approves an event change request for admin (API 17). */
export function useApproveAdminEventChangeRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, reviewNote }: { requestId: string; reviewNote?: string }) =>
      approveAdminEventChangeRequest(requestId, reviewNote),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-reviews"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-change-requests"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-review", variables.requestId] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-change-request", variables.requestId] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminQueueCounts });
    },
  });
}

/** Rejects an event change request for admin (API 18). */
export function useRejectAdminEventChangeRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, reason }: { requestId: string; reason: string }) =>
      rejectAdminEventChangeRequest(requestId, reason),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-reviews"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-change-requests"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-review", variables.requestId] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-change-request", variables.requestId] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminQueueCounts });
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

/** Forces an emergency sales pause on an event by platform admin (API 21). */
export function usePauseAdminEventSales() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ eventId, reason }: { eventId: string; reason: string }) =>
      pauseAdminEventSales(eventId, reason),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-reviews"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-review", variables.eventId] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "featured-events"] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(variables.eventId) });
    },
  });
}

/** Lifts a sales pause on an event by platform admin (API 22). */
export function useResumeAdminEventSales() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (eventId: string) => resumeAdminEventSales(eventId),
    onSuccess: (_data, eventId) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-reviews"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-review", eventId] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "featured-events"] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(eventId) });
    },
  });
}

/** Removes violating content fields from an event by platform admin (API 23). */
export function useRemoveAdminContent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      eventId,
      targetFields,
      reason,
    }: {
      eventId: string;
      targetFields: string[];
      reason: string;
    }) => removeAdminEventContent(eventId, targetFields, reason),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-reviews"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "event-review", variables.eventId] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(variables.eventId) });
    },
  });
}
