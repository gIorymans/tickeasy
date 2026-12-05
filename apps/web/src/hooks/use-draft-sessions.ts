"use client";

import { useState } from "react";
import { useFieldArray, useFormContext } from "react-hook-form";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { followingEndsAt, sessionUtcValue, suggestedCheckin, type SessionTimeField } from "@/lib/organization/event-sessions";

/** Mutations share the creator form so existing autosave persists UTC session timestamps. */
export function useDraftSessions() {
  const { control, getValues, setValue } = useFormContext<EventDraftValues>();
  const { append, remove } = useFieldArray({ control, name: "sessions", keyName: "formKey" });
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const add = () => {
    const id = crypto.randomUUID();
    append({ id, startsAt: null, endsAt: null, checkinOpensAt: null, checkinClosesAt: null });
    setExpandedId(id);
    requestAnimationFrame(() => document.getElementById(`session-${id}-startsAt`)?.focus());
  };
  const duplicate = (index: number) => {
    const id = crypto.randomUUID();
    append({ ...getValues(`sessions.${index}`), id });
    setExpandedId(id);
    requestAnimationFrame(() => document.getElementById(`session-${id}-startsAt`)?.focus());
  };
  const change = (index: number, field: SessionTimeField, local: string) => {
    const value = sessionUtcValue(local, true);
    const session = structuredClone(getValues(`sessions.${index}`));
    setValue(`sessions.${index}.${field}`, value, { shouldDirty: true });
    if (field === "startsAt" && value) {
      setValue(`sessions.${index}.endsAt`, followingEndsAt(session.startsAt, session.endsAt, value), { shouldDirty: true });
      const previous = session.startsAt ? suggestedCheckin(session.startsAt) : null;
      const suggestion = suggestedCheckin(value);
      for (const checkinField of ["checkinOpensAt", "checkinClosesAt"] as const) {
        // Preserve deliberately adjusted check-in times when a start time changes.
        if (!session[checkinField] || Date.parse(session[checkinField]) === Date.parse(previous?.[checkinField] ?? "")) setValue(`sessions.${index}.${checkinField}`, suggestion[checkinField], { shouldDirty: true });
      }
    }
  };
  const confirmDelete = () => {
    const index = getValues("sessions").findIndex((session) => session.id === deleteId);
    if (index >= 0) remove(index);
    if (expandedId === deleteId) setExpandedId(null);
    setDeleteId(null);
  };
  return { expandedId, setExpandedId, deleteId, setDeleteId, add, duplicate, change, confirmDelete };
}
