"use client";
import { useState } from "react";
import { broadcastIssues } from "@/lib/organization/broadcast";
import { sessionUtcValue } from "@/lib/organization/event-sessions";
import type { BroadcastValues } from "@/types/org-broadcast";

/** Composer values survive failed mutations and validation is repeated immediately before confirmation. */
export function useBroadcastComposer(sessionIds: string[]) {
  const [values, setValues] = useState<BroadcastValues>({ session_id: null, channel: "EMAIL", title: "", content: "", scheduled_at: null });
  const [scheduled, setScheduled] = useState(false);
  const [localTime, setLocalTime] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const issues = broadcastIssues(values, scheduled, sessionIds);
  function update<K extends keyof BroadcastValues>(key: K, value: BroadcastValues[K]) { setValues((previous) => ({ ...previous, [key]: value })); }
  function chooseTiming(next: boolean) {
    setScheduled(next);
    update("scheduled_at", next ? sessionUtcValue(localTime) : null);
  }
  function changeTime(value: string) { setLocalTime(value); update("scheduled_at", sessionUtcValue(value)); }
  function validate() {
    setAttempted(true);
    return !Object.values(broadcastIssues(values, scheduled, sessionIds)).some(Boolean);
  }
  return { values, update, scheduled, chooseTiming, localTime, changeTime, attempted, issues, validate, confirmOpen, setConfirmOpen };
}
