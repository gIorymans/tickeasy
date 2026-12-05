"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { UseFormReturn } from "react-hook-form";
import { orgEventEditorPath } from "@/config/org-routes";
import { useRouter } from "@/i18n/navigation";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { saveEventDraft } from "@/services/event-draft-service";
import { saveEventPolicies } from "@/services/event-policy-service";
import { createOrgEvent, replaceOrgEventBanner, syncOrgEventSessions, updateOrgEvent } from "@/services/org-event-service";
import { syncOrgEventTicketing } from "@/services/org-event-ticketing-service";
import { QUERY_KEYS } from "./query-keys";

const STEP_INFORMATION = 0;
const STEP_SESSIONS = 1;
const STEP_TICKETING = 2;
const STEP_POLICY = 3;

const uploadBanner = async (eventId: string, values: EventDraftValues): Promise<string> =>
  values.bannerUrl.startsWith("data:") ? replaceOrgEventBanner(eventId, values.bannerUrl, values.bannerName) : values.bannerUrl;

/**
 * Pushes the integrated parts of the creator to the catalog when a step is confirmed. Autosave keeps
 * writing to the browser, which still holds the parts that have no API integration yet.
 * @param draftKeyPrefix browser draft key of this member, without the event id
 * @param finish stops autosave and removes the current browser draft around the creation
 * @param initiallyFailed the previous screen created the event but could not finish saving it
 */
export function useEventServerSync(eventId: string, draftKeyPrefix: string, form: UseFormReturn<EventDraftValues>, finish: (action: () => Promise<void>) => Promise<void>, initiallyFailed: boolean) {
  const [error, setError] = useState<"failed" | "create-first" | null>(initiallyFailed ? "failed" : null);
  const [isPending, setIsPending] = useState(false);
  const [cause, setCause] = useState<unknown>(null);
  const active = useRef(false);
  const router = useRouter();
  const client = useQueryClient();

  /** Moves the browser draft to the new id, so the remaining steps continue on the real event. */
  const create = () => finish(async () => {
    const values = structuredClone(form.getValues());
    const id = await createOrgEvent(values);
    // From here the event exists: a failure must not lead to a second POST.
    let failed = false;
    try { values.bannerUrl = await uploadBanner(id, values); } catch { failed = true; }
    try { await saveEventDraft(`${draftKeyPrefix}:${id}`, values); } catch { failed = true; }
    await client.invalidateQueries({ queryKey: QUERY_KEYS.org });
    router.replace(`${orgEventEditorPath(id)}?step=${failed ? `${STEP_INFORMATION + 1}&sync=failed` : STEP_SESSIONS + 1}`, { scroll: false });
  });

  const push = async (step: number) => {
    const values = form.getValues();
    if (step === STEP_INFORMATION) {
      await updateOrgEvent(eventId, values);
      form.setValue("bannerUrl", await uploadBanner(eventId, values), { shouldDirty: true });
    } else if (step === STEP_SESSIONS) {
      await syncOrgEventSessions(eventId, values.sessions, (localId, serverId) => {
        form.setValue("sessions", form.getValues("sessions").map((session) => session.id === localId ? { ...session, id: serverId } : session), { shouldDirty: true });
      });
    } else if (step === STEP_POLICY) {
      await saveEventPolicies(eventId, values);
    } else if (step === STEP_TICKETING) {
      await syncOrgEventTicketing(eventId, values.ticketing, (update) => {
        form.setValue("ticketing", update(form.getValues("ticketing")), { shouldDirty: true });
      });
    }
    await client.invalidateQueries({ queryKey: QUERY_KEYS.org });
  };

  /** @returns true when the creator may continue on this screen; false after an error or a redirect */
  const run = async (step: number): Promise<boolean> => {
    if (step > STEP_POLICY) return true;
    if (active.current) return false;
    if (eventId === "new" && step !== STEP_INFORMATION) { setError("create-first"); return false; }
    active.current = true; setIsPending(true); setError(null); setCause(null);
    try {
      if (eventId === "new") { await create(); return false; }
      await push(step);
      return true;
    } catch (failure) { setCause(failure); setError("failed"); return false; }
    finally { active.current = false; setIsPending(false); }
  };
  return { run, error, cause, isPending };
}
