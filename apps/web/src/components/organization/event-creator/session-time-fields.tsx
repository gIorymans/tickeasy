"use client";

import { sessionLocalValue, type DraftSession, type SessionTimeField, type SessionIssue } from "@/lib/organization/event-sessions";
import { CREATOR_INPUT } from "./creator-fields";
import { useSessionsCopy } from "./sessions-copy";

/** Venue-zone datetime controls; labels and per-field errors remain explicit for keyboard users. */
export function SessionTimeFields({ session, issues, onChange }: {
  session: DraftSession; issues: SessionIssue[]; onChange: (field: SessionTimeField, value: string) => void;
}) {
  const t = useSessionsCopy();
  return <div className="flex flex-col gap-xl">
    {([["startsAt", "endsAt"], ["checkinOpensAt", "checkinClosesAt"]] as const).map((fields, index) => <fieldset key={fields[0]} className="min-w-0">
      {index === 1 && <legend className="mb-md text-label-md">{t.checkin}</legend>}
      <div className="grid min-w-0 gap-lg sm:grid-cols-2">{fields.map((field) => {
        const issue = issues.find((item) => item.field === field);
        const id = `session-${session.id}-${field}`;
        return <div key={field} className="flex min-w-0 flex-col gap-sm">
          <label htmlFor={id} className="text-label-md">{t[field]}</label>
          <input id={id} type="datetime-local" required value={sessionLocalValue(session[field])} onChange={(event) => onChange(field, event.target.value)} aria-invalid={Boolean(issue)} aria-describedby={`${id}-zone${issue ? ` ${id}-error` : ""}`} className={`${CREATOR_INPUT} min-w-0 w-full tabular-nums ${issue ? "border-danger" : ""}`} />
          <p id={`${id}-zone`} className="text-body-sm text-ink-subtle">{t.timezone}</p>
          {issue && <p id={`${id}-error`} className="text-body-sm text-danger">{t[issue.key]}</p>}
        </div>;
      })}</div>
    </fieldset>)}
  </div>;
}
