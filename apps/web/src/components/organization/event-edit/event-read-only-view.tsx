"use client";

import { useQuery } from "@tanstack/react-query";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { loadOrgEventEditor } from "@/services/org-event-service";
import type { EventEditSection, OrgEventEditData } from "@/types/org-event-edit";
import { EditorReadOnlyProvider } from "../event-creator/read-only-context";
import { SkeletonBlock } from "../ui/skeleton-block";
import { useEditCopy } from "./edit-copy";
import { EditInformation } from "./edit-information";
import { EditSessions } from "./edit-sessions";
import { EditTicketing } from "./edit-ticketing";

/**
 * The approved-event section forms for an event the organizer cannot edit in its state (awaiting
 * approval, completed, cancelled): same layout, every field disabled, no add, remove or save control.
 */
export function EventReadOnlyView({ eventId, section }: { eventId: string; section: EventEditSection }) {
  const t = useEditCopy();
  const query = useQuery({ queryKey: ["org", "event-read-only", eventId], queryFn: () => loadOrgEventEditor(eventId), retry: false });
  if (query.isPending) return <div role="status" className="flex max-w-reading-max flex-col gap-lg"><p className="text-body-sm">{t.loading}</p><SkeletonBlock className="h-4xl" /><SkeletonBlock className="h-4xl" /></div>;
  if (!query.data) return <div role="alert" className="flex flex-col items-start gap-lg"><p>{t.loadError}</p><Button variant="secondary" size="compact" disabled={query.isFetching} onClick={() => void query.refetch()}>{t.retry}</Button></div>;
  return <ReadOnlySection key={`${eventId}-${section}`} section={section} data={{ values: query.data.values, inventory: [], seatMapLocked: true, pendingChange: null }} />;
}

function ReadOnlySection({ section, data }: { section: EventEditSection; data: OrgEventEditData }) {
  const form = useForm<EventDraftValues>({ defaultValues: data.values });
  const values = useWatch({ control: form.control }) as EventDraftValues;
  return <EditorReadOnlyProvider value><FormProvider {...form}><form noValidate onSubmit={(event) => event.preventDefault()} className="flex min-w-0 flex-col gap-xl bg-surface p-lg sm:p-xl">
    <fieldset disabled className="contents">{section === "info" ? <EditInformation values={values} /> : section === "sessions" ? <EditSessions values={values} /> : <EditTicketing values={values} data={data} issues={[]} />}</fieldset>
  </form></FormProvider></EditorReadOnlyProvider>;
}
