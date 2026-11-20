"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { pauseOrgEventSales, resumeOrgEventSales, setOrgSalePaused } from "@/services/org-event-operations-service";
import { createRefundRequest, fetchRefundImpact, listRefundRequests, toRefundImpactView } from "@/services/refund-request-service";
import { UNFINISHED_REFUND_STATUSES } from "@/types/refund-requests";

const refundRequestsKey = (eventId: string) => ["org", "refund-requests", eventId] as const;
const refundImpactKey = (eventId: string) => ["org", "refund-impact", eventId] as const;

/** Refresh every profile projection and list after a lifecycle transition. */
export function useRefreshEventOperations(eventId: string) {
  const client = useQueryClient();
  return () => Promise.all([
    client.invalidateQueries({ queryKey: ["org", "events", eventId] }),
    client.invalidateQueries({ queryKey: ["org", "event-list"] }),
    client.invalidateQueries({ queryKey: ["org-event-overview", eventId] }),
    client.invalidateQueries({ queryKey: ["org", "approved-editor", eventId] }),
    client.invalidateQueries({ queryKey: refundRequestsKey(eventId) }),
    client.invalidateQueries({ queryKey: refundImpactKey(eventId) }),
  ]);
}

/** A failed sale mutation keeps the confirmation open and allows a deliberate retry. */
export function useOrgSaleTransition(eventId: string, paused: boolean, onSuccess: () => void) {
  const refresh = useRefreshEventOperations(eventId);
  return useMutation({ mutationFn: () => setOrgSalePaused(eventId, paused), onSuccess: async () => { onSuccess(); await refresh(); } });
}

/** Organizer pauses event ticket sales with a reason for the buyers (API 19). */
export function usePauseOrgEventSales(eventId: string, onSuccess?: () => void) {
  const refresh = useRefreshEventOperations(eventId);
  return useMutation({
    mutationFn: (reason?: string) => pauseOrgEventSales(eventId, reason),
    onSuccess: async () => {
      onSuccess?.();
      await refresh();
    },
  });
}

/** Organizer lifts the sales pause of the event (API 20). */
export function useResumeOrgEventSales(eventId: string, onSuccess?: () => void) {
  const refresh = useRefreshEventOperations(eventId);
  return useMutation({
    mutationFn: () => resumeOrgEventSales(eventId),
    onSuccess: async () => {
      onSuccess?.();
      await refresh();
    },
  });
}

/** Refund requests of the event, newest first. */
export function useOrgRefundRequests(eventId: string, enabled = true) {
  return useQuery({ queryKey: refundRequestsKey(eventId), queryFn: ({ signal }) => listRefundRequests(eventId, signal), enabled, retry: false });
}

/** Sessions held by a request that is not finished; they cannot be put in a new request. */
export function useClaimedSessions(eventId: string, enabled: boolean) {
  const query = useOrgRefundRequests(eventId, enabled);
  const claimed = useMemo(() => {
    const ids = new Set<string>();
    for (const request of query.data?.content ?? []) {
      if (UNFINISHED_REFUND_STATUSES.includes(request.status)) request.sessions.forEach((session) => ids.add(session.sessionId));
    }
    return ids;
  }, [query.data]);
  return { query, claimed };
}

/**
 * Refund request draft for one session or the whole event: authoritative impact, the reason for
 * the admin, the buyer announcement and the submission. A submission is never retried by itself.
 */
export function useOrgCancellation(eventId: string, sessionId: string | null, initialAnnouncement: string, onSuccess: () => void) {
  const refresh = useRefreshEventOperations(eventId);
  const [announcement, setAnnouncement] = useState(initialAnnouncement);
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const impact = useQuery({ queryKey: refundImpactKey(eventId), queryFn: ({ signal }) => fetchRefundImpact(eventId, signal), retry: false, staleTime: 0 });
  const quote = useMemo(() => impact.data ? toRefundImpactView(impact.data, sessionId) : null, [impact.data, sessionId]);
  const submit = useMutation({
    mutationFn: () => createRefundRequest(eventId, sessionId
      ? { scope: "SESSIONS", sessionIds: [sessionId], reasonType: "SESSION_CANCELLED", reason, announcementText: announcement }
      : { scope: "EVENT", reasonType: "EVENT_CANCELLED", reason, announcementText: announcement }),
    onSuccess: async () => { onSuccess(); await refresh(); },
  });
  const blocked = !quote || impact.isError || quote.claimedByRefundRequestId !== null || quote.refundAllowed === false;
  const complete = Boolean(reason.trim() && announcement.trim());
  const confirm = () => {
    setTouched(true);
    if (!blocked && complete && !submit.isPending) submit.mutate();
  };
  const edit = (apply: () => void) => { apply(); submit.reset(); };
  return {
    announcement, changeAnnouncement: (value: string) => edit(() => setAnnouncement(value)),
    reason, changeReason: (value: string) => edit(() => setReason(value)),
    touched, setTouched, impact, quote, submit, blocked, complete, confirm,
  };
}
