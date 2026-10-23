"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { affectedEditTickets, eventEditChanges, eventEditIssues, immediateEventEdit } from "@/lib/organization/event-edit";
import { saveApprovedEventEdit } from "@/services/org-event-edit-service";
import type { EventEditSection, OrgEventEditData } from "@/types/org-event-edit";

/** Section editing state and mutations; failures preserve every entered value and the reason. */
export function useApprovedEventEdit(eventId: string, section: EventEditSection, initialData: OrgEventEditData) {
  const locale = useLocale() === "en" ? "en" : "vi";
  const client = useQueryClient();
  const queryKey = ["org", "approved-editor", eventId];
  const form = useForm<EventDraftValues>({ defaultValues: initialData.values });
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonTouched, setReasonTouched] = useState(false);
  const [saved, setSaved] = useState<"immediate" | "review" | null>(null);
  const [baseline, setBaseline] = useState(initialData);
  const values = useWatch({ control: form.control }) as EventDraftValues;
  const changes = baseline ? eventEditChanges(baseline.values, values, section, locale) : [];
  const issues = baseline ? eventEditIssues(baseline, values, section) : [];
  const immediate = immediateEventEdit(baseline.values, values, section);
  const hasImmediate = baseline !== null && JSON.stringify(immediate) !== JSON.stringify(baseline.values);
  const affected = baseline ? affectedEditTickets(baseline, values, section) : 0;
  const mutation = useMutation({
    mutationFn: (submissionReason: string | null) => saveApprovedEventEdit(eventId, form.getValues(), section, submissionReason),
    onSuccess: async (response, submissionReason) => {
      client.setQueryData(queryKey, response);
      setBaseline(response.data);
      setSaved(submissionReason === null ? "immediate" : "review");
      if (submissionReason !== null) { form.reset(response.data.values); setReviewOpen(false); setReason(""); setReasonTouched(false); }
      await Promise.all([client.invalidateQueries({ queryKey: ["org", "events", eventId] }), client.invalidateQueries({ queryKey: ["org", "event-list"] }), client.invalidateQueries({ queryKey: ["org", "promotions", eventId] })]);
    },
  });
  const save = () => { setSaved(null); mutation.mutate(null); };
  const submit = () => { setReasonTouched(true); if (reason.trim() && changes.length && !issues.length && !mutation.isPending) { setSaved(null); mutation.mutate(reason); } };
  return { baseline, form, values, changes, issues, hasImmediate, affected, mutation, reviewOpen, setReviewOpen, reason, setReason, reasonTouched, setReasonTouched, saved, save, submit };
}
