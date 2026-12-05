"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useQuery } from "@tanstack/react-query";
import type { AppLocale } from "@/i18n/routing";
import { emptyEventDraft, getEventDraftIssues, type EventDraftValues } from "@/lib/organization/event-draft";
import { fetchCategories, fetchCities } from "@/services/catalog-service";
import { deleteEventDraft, loadEventDraft, saveEventDraft } from "@/services/event-draft-service";

/** The creator has no control for venue capacity or the waiting room, so older drafts must not keep them. */
function withoutRetiredSettings(values: EventDraftValues): EventDraftValues {
  return { ...values, venue: { ...values.venue, maxCapacity: null }, salesPolicy: { ...values.salesPolicy, waitingRoomEnabled: false } };
}

/** Form state, local persistence and reference-data loading for event information. */
export function useEventDraft(storageKey: string, locale: AppLocale, initialValues?: EventDraftValues) {
  const form = useForm<EventDraftValues>({ defaultValues: emptyEventDraft() });
  const values = useWatch({ control: form.control }) as EventDraftValues;
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const lastSaved = useRef("");
  const paused = useRef(false);
  const { reset, getValues } = form;
  const reference = useQuery({
    queryKey: ["event-creator-options", locale],
    queryFn: async () => { const [categories, cities] = await Promise.all([fetchCategories(locale), fetchCities(locale)]); return { categories, cities }; },
    retry: false,
  });
  useEffect(() => {
    let active = true;
    loadEventDraft(storageKey).then(({ data }) => {
      if (!active) return;
      const initial = withoutRetiredSettings(data?.values ?? initialValues ?? emptyEventDraft());
      reset(initial); lastSaved.current = JSON.stringify(initial);
      setSavedAt(data?.updatedAt ?? null); setSaveState(data ? "saved" : "idle"); setLoadState("ready");
    }).catch(() => { if (active) setLoadState("error"); });
    return () => { active = false; };
  }, [storageKey, reset, revision, initialValues]);
  const save = useCallback(async () => {
    if (loadState !== "ready" || paused.current) return false;
    const current = structuredClone(getValues());
    const serialized = JSON.stringify(current);
    if (lastSaved.current === serialized) return true;
    setSaveState("saving");
    // Serialize writes so a slow earlier blur cannot overwrite a newer draft.
    const task = queue.current.then(() => saveEventDraft(storageKey, current));
    queue.current = task.catch(() => undefined);
    try {
      const result = await task;
      lastSaved.current = serialized; setSavedAt(result.data.updatedAt); setSaveState("saved"); return true;
    } catch { setSaveState("error"); return false; }
  }, [getValues, loadState, storageKey]);
  // Blur is the primary save trigger; a short idle save also covers file changes and FAQ ordering.
  useEffect(() => {
    if (loadState !== "ready") return;
    const timer = window.setTimeout(() => { void save(); }, 800);
    return () => window.clearTimeout(timer);
  }, [values, loadState, save]);
  useEffect(() => {
    const flush = () => { void save(); };
    const hidden = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", hidden);
    return () => { window.removeEventListener("pagehide", flush); document.removeEventListener("visibilitychange", hidden); };
  }, [save]);
  const finish = async (action: () => Promise<void>) => {
    paused.current = true;
    await queue.current;
    try {
      // Fail local cleanup before a remote transition; a successful submission must not be retried.
      await deleteEventDraft(storageKey);
      try { await action(); }
      catch (error) { await saveEventDraft(storageKey, structuredClone(getValues())); throw error; }
    } catch (error) { paused.current = false; throw error; }
  };
  return { form, values, issues: useMemo(() => getEventDraftIssues(values), [values]), reference, loadState, saveState, savedAt, save, finish,
    retryLoad: () => { setLoadState("loading"); setRevision((value) => value + 1); } };
}
