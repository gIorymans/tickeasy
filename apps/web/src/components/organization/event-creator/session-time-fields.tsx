"use client";

import { sessionLocalValue, type DraftSession, type SessionTimeField, type SessionIssue } from "@/lib/organization/event-sessions";
import { QuarterHourDateTime } from "./quarter-hour-date-time";
import { useSessionsCopy } from "./sessions-copy";

/** Venue-zone datetime controls; labels and per-field errors remain explicit for keyboard users. */
export function SessionTimeFields({ session, issues, onChange }: {
  session: DraftSession; issues: SessionIssue[]; onChange: (field: SessionTimeField, value: string) => void;
}) {
  const t = useSessionsCopy();
  return <div className="flex flex-col gap-xl">
    {([["startsAt", "endsAt"], ["checkinOpensAt", "checkinClosesAt"]] as const).map((fields, index) => <fieldset key={fields[0]} className="min-w-0">
      {index === 1 && <legend className="sr-only">{t.checkin}</legend>}
      <div className="grid min-w-0 gap-lg sm:grid-cols-2">{fields.map((field) => {
        // An empty field is listed under "Still missing"; inline errors are for values that are wrong.
        const issue = issues.find((item) => item.field === field && item.key !== "required");
        const id = `session-${session.id}-${field}`;
        return <div key={field} className="flex min-w-0 flex-col gap-sm">
          <label htmlFor={id} className="text-label-md">{t[field]}</label>
          <QuarterHourDateTime id={id} required value={sessionLocalValue(session[field])} onChange={(value) => onChange(field, value)} invalid={Boolean(issue)} describedBy={`sessions-timezone${issue ? ` ${id}-error` : ""}`} />
          {issue && <p id={`${id}-error`} className="text-body-sm text-danger">{t[issue.key]}</p>}
        </div>;
      })}</div>
    </fieldset>)}
  </div>;
}
