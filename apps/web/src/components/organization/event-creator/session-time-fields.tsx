"use client";

import { defaultEndsAt, sessionLocalValue, suggestedCheckin, type DraftSession, type SessionTimeField, type SessionIssue } from "@/lib/organization/event-sessions";
import { QuarterHourDateTime } from "./quarter-hour-date-time";
import { useSessionsCopy } from "./sessions-copy";

/** Venue-zone datetime controls; labels and per-field errors remain explicit for keyboard users. */
export function SessionTimeFields({ session, issues, onChange }: {
  session: DraftSession; issues: SessionIssue[]; onChange: (field: SessionTimeField, value: string) => void;
}) {
  const t = useSessionsCopy();
  const suggestion = session.startsAt ? suggestedCheckin(session.startsAt) : null;
  const defaultValue = (field: SessionTimeField) => {
    if (!session.startsAt || !suggestion || field === "startsAt") return undefined;
    return sessionLocalValue(field === "endsAt" ? defaultEndsAt(session.startsAt) : suggestion[field]);
  };
  // The hint stays only while the check-in time is still the platform default.
  const defaultHint = (field: SessionTimeField) => {
    if (field !== "checkinOpensAt" && field !== "checkinClosesAt") return null;
    const value = session[field];
    if (value && Date.parse(value) !== Date.parse(suggestion?.[field] ?? "")) return null;
    return field === "checkinOpensAt" ? t.checkinOpensDefault : t.checkinClosesDefault;
  };
  return <div className="flex flex-col gap-xl">
    {([["startsAt", "endsAt"], ["checkinOpensAt", "checkinClosesAt"]] as const).map((fields, index) => <fieldset key={fields[0]} className="min-w-0">
      {index === 1 && <legend className="sr-only">{t.checkin}</legend>}
      <div className="grid min-w-0 gap-lg sm:grid-cols-2">{fields.map((field) => {
        // An empty field is listed under "Still missing"; inline errors are for values that are wrong.
        const issue = issues.find((item) => item.field === field && item.key !== "required");
        const id = `session-${session.id}-${field}`;
        const hint = defaultHint(field);
        return <div key={field} className="flex min-w-0 flex-col gap-sm">
          <label htmlFor={id} className="text-label-md">{t[field]}</label>
          <QuarterHourDateTime id={id} required value={sessionLocalValue(session[field])} defaultValue={defaultValue(field)} onChange={(value) => onChange(field, value)} invalid={Boolean(issue)} describedBy={`sessions-timezone${hint ? ` ${id}-hint` : ""}${issue ? ` ${id}-error` : ""}`} />
          {hint && <p id={`${id}-hint`} className="text-body-sm text-ink">{hint}</p>}
          {issue && <p id={`${id}-error`} className="text-body-sm text-danger">{t[issue.key]}</p>}
        </div>;
      })}</div>
    </fieldset>)}
  </div>;
}
