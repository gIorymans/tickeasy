"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { cancelOrgEvent, fetchCancellationImpact, sendOrgCancellationCode, setOrgSalePaused } from "@/services/org-event-operations-service";

/** Refresh every profile projection and list after a lifecycle transition. */
export function useRefreshEventOperations(eventId: string) {
  const client = useQueryClient();
  return () => Promise.all([
    client.invalidateQueries({ queryKey: ["org", "events", eventId] }),
    client.invalidateQueries({ queryKey: ["org", "event-list"] }),
    client.invalidateQueries({ queryKey: ["org-event-overview", eventId] }),
    client.invalidateQueries({ queryKey: ["org", "approved-editor", eventId] }),
    client.invalidateQueries({ queryKey: ["org", "cancellation-refunds", eventId] }),
  ]);
}

/** A failed sale mutation keeps the confirmation open and allows a deliberate retry. */
export function useOrgSaleTransition(eventId: string, paused: boolean, onSuccess: () => void) {
  const refresh = useRefreshEventOperations(eventId);
  return useMutation({ mutationFn: () => setOrgSalePaused(eventId, paused), onSuccess: async () => { onSuccess(); await refresh(); } });
}

/** Cancellation draft, impact load, challenge and final mutation are isolated from presentation. */
export function useOrgCancellation(eventId: string, sessionId: string | null, initialAnnouncement: string, onSuccess: () => void) {
  const refresh = useRefreshEventOperations(eventId);
  const [announcement, setAnnouncement] = useState(initialAnnouncement);
  const [touched, setTouched] = useState(false);
  const [code, setCode] = useState("");
  const impact = useQuery({ queryKey: ["org", "cancellation-impact", eventId, sessionId], queryFn: () => fetchCancellationImpact(eventId, sessionId), retry: false, staleTime: 0 });
  const send = useMutation({ mutationFn: () => sendOrgCancellationCode(eventId, sessionId, announcement), onSuccess: () => setCode("") });
  const cancel = useMutation({ mutationFn: () => cancelOrgEvent(eventId, sessionId, announcement, send.data?.data.id ?? "", code), onSuccess: async () => { onSuccess(); await refresh(); } });
  const pending = cancel.isPending || send.isPending;
  const changeAnnouncement = (value: string) => { setAnnouncement(value); send.reset(); cancel.reset(); setCode(""); };
  const sendCode = async () => {
    setTouched(true);
    if (!announcement.trim() || pending) return false;
    cancel.reset();
    // Both outcomes are handled by the mutation state and rendered beside the OTP input.
    return send.mutateAsync().then(() => true, () => false);
  };
  const confirm = () => { if (send.data && code.length === 6 && announcement.trim() && impact.data && !impact.isError && !pending) cancel.mutate(); };
  return { announcement, changeAnnouncement, touched, setTouched, code, setCode, impact, send, cancel, pending, sendCode, confirm };
}
