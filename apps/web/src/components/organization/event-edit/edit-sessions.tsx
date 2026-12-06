"use client";
import { useFormContext } from "react-hook-form";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { getSessionOrderIssues, sessionLocalValue, sessionUtcValue, overlappingSessionIds } from "@/lib/organization/event-sessions";
import { QuarterHourDateTime } from "../event-creator/quarter-hour-date-time";
import { EditField } from "./edit-fields";
import { useEditCopy } from "./edit-copy";
import { useSessionsCopy } from "../event-creator/sessions-copy";

/** Times stay in UTC in the form model; controls always use the venue time zone. */
export function EditSessions({ values }: { values: EventDraftValues }) {
  const t = useEditCopy(); const sessionsCopy = useSessionsCopy();
  const { setValue } = useFormContext<EventDraftValues>();
  const overlaps = overlappingSessionIds(values.sessions);
  return <div className="flex flex-col gap-xl">{values.sessions.length === 0 ? <p className="text-body-md">{t.noSessions}</p> : <p className="text-body-sm text-ink-subtle">{t.timezone}</p>}{values.sessions.map((session, index) => <section key={session.id} className="flex min-w-0 flex-col gap-lg border-t border-border pt-xl first-of-type:border-t-0 first-of-type:pt-0"><h3 className="text-headline-sm">{t.session} {index + 1}</h3><div className="grid min-w-0 gap-lg sm:grid-cols-2">{(["startsAt", "endsAt"] as const).map((field) => {
    const issue = getSessionOrderIssues(session).find((entry) => entry.field === field); const id = `edit-session-${index}-${field}`;
    return <EditField key={field} id={id} label={t[field]} review error={issue ? t.sessionError : undefined}><QuarterHourDateTime id={id} required value={sessionLocalValue(session[field])} onChange={(local) => setValue(`sessions.${index}.${field}`, sessionUtcValue(local, true), { shouldDirty: true })} invalid={Boolean(issue)} describedBy={issue ? `${id}-error` : undefined} /></EditField>;
  })}</div>{overlaps.has(session.id) && <p className="bg-warning-surface p-lg text-body-sm">{sessionsCopy.overlap}</p>}</section>)}</div>;
}
