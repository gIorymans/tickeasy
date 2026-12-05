import { z } from "zod";

const timestamp = z.iso.datetime().nullable();

/** Incomplete local draft of catalog event_sessions, before a seat map is assigned. */
export const draftSessionSchema = z.object({
  id: z.string(),
  startsAt: timestamp,
  endsAt: timestamp,
  checkinOpensAt: timestamp,
  checkinClosesAt: timestamp,
});

export type DraftSession = z.infer<typeof draftSessionSchema>;
export type SessionTimeField = Exclude<keyof DraftSession, "id">;
export type SessionIssue = { field: SessionTimeField; key: "required" | "startInPast" | "endBeforeStart" | "invalidCheckin" | "checkinOpensLate" | "checkinClosesEarly" | "checkinClosesLate" };

/** Check-in may stay open at most this long after the session ends; mirrors the catalog validator. */
const CHECKIN_CLOSE_GRACE_MS = 24 * 60 * 60_000;

/** Convert a UTC instant to a native datetime-local value in Vietnam, independent of device zone. */
export function sessionLocalValue(value: string | null): string {
  if (!value) return "";
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

const TIME_STEP_MS = 15 * 60_000;

/** Interpret user input as venue time, never as the device's local time. `snap` rounds minutes to the nearest 15, as the picker seeds "now". */
export function sessionUtcValue(value: string, snap = false): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}:00+07:00`);
  if (!Number.isFinite(parsed.getTime())) return null;
  const utc = parsed.toISOString();
  if (sessionLocalValue(utc) !== value) return null;
  return snap ? new Date(Math.round(parsed.getTime() / TIME_STEP_MS) * TIME_STEP_MS).toISOString() : utc;
}

/**
 * Required timestamps and ordered intervals only. For published events, whose sessions may already
 * have started and whose edit form does not expose the check-in window.
 */
export function getSessionOrderIssues(session: DraftSession): SessionIssue[] {
  const issues: SessionIssue[] = [];
  for (const field of ["startsAt", "endsAt", "checkinOpensAt", "checkinClosesAt"] as const) {
    if (!session[field]) issues.push({ field, key: "required" });
  }
  if (session.startsAt && session.endsAt && Date.parse(session.endsAt) <= Date.parse(session.startsAt)) issues.push({ field: "endsAt", key: "endBeforeStart" });
  if (session.checkinOpensAt && session.checkinClosesAt && Date.parse(session.checkinClosesAt) <= Date.parse(session.checkinOpensAt)) issues.push({ field: "checkinClosesAt", key: "invalidCheckin" });
  return issues;
}

/** Order rules plus a future start and a check-in window around it; overlap is advisory, not a blocking error. */
export function getSessionIssues(session: DraftSession): SessionIssue[] {
  const issues = getSessionOrderIssues(session);
  if (session.startsAt && Date.parse(session.startsAt) <= Date.now()) issues.push({ field: "startsAt", key: "startInPast" });
  if (session.checkinOpensAt && session.startsAt && Date.parse(session.checkinOpensAt) > Date.parse(session.startsAt)) issues.push({ field: "checkinOpensAt", key: "checkinOpensLate" });
  if (session.checkinClosesAt && session.startsAt && Date.parse(session.checkinClosesAt) <= Date.parse(session.startsAt)) issues.push({ field: "checkinClosesAt", key: "checkinClosesEarly" });
  if (session.checkinClosesAt && session.endsAt && Date.parse(session.checkinClosesAt) > Date.parse(session.endsAt) + CHECKIN_CLOSE_GRACE_MS) issues.push({ field: "checkinClosesAt", key: "checkinClosesLate" });
  return issues;
}

/** Detect all overlapping performance intervals, including cross-midnight sessions. */
export function overlappingSessionIds(sessions: DraftSession[]): Set<string> {
  const overlapping = new Set<string>();
  sessions.forEach((session, index) => {
    if (!session.startsAt || !session.endsAt || Date.parse(session.endsAt) <= Date.parse(session.startsAt)) return;
    for (const other of sessions.slice(index + 1)) {
      if (other.startsAt && other.endsAt && Date.parse(other.endsAt) > Date.parse(other.startsAt) && Date.parse(session.startsAt) < Date.parse(other.endsAt) && Date.parse(other.startsAt) < Date.parse(session.endsAt)) {
        overlapping.add(session.id); overlapping.add(other.id);
      }
    }
  });
  return overlapping;
}

/** Group more than six sessions by venue month, keeping unfinished sessions editable. */
export function groupDraftSessions(sessions: DraftSession[], locale: string) {
  const sorted = sessions.map((session, index) => ({ session, index })).sort((a, b) => (a.session.startsAt ?? "z").localeCompare(b.session.startsAt ?? "z"));
  if (sessions.length <= 6) return [{ key: "all", label: null, items: sorted }];
  const groups = new Map<string, { key: string; label: string | null; items: typeof sorted }>();
  for (const item of sorted) {
    const key = item.session.startsAt ? sessionLocalValue(item.session.startsAt).slice(0, 7) : "undated";
    if (!groups.has(key)) groups.set(key, { key, label: item.session.startsAt ? new Intl.DateTimeFormat(locale, { timeZone: "Asia/Ho_Chi_Minh", month: "long", year: "numeric" }).format(new Date(item.session.startsAt)) : null, items: [] });
    groups.get(key)!.items.push(item);
  }
  return [...groups.values()];
}

const SESSION_LENGTH_MS = 4 * 60 * 60_000;
const DEFAULT_START_HOUR = "19:00";

/** Default for an empty "from" field: 19:00 tomorrow in the venue zone. */
export function defaultStartsAt(): string {
  const tomorrow = sessionLocalValue(new Date(Date.now() + 24 * 60 * 60_000).toISOString()).slice(0, 10);
  return sessionUtcValue(`${tomorrow}T${DEFAULT_START_HOUR}`)!;
}

/** Default for the matching "to" field: four hours after the start. */
export function defaultEndsAt(startsAt: string): string {
  return new Date(Date.parse(startsAt) + SESSION_LENGTH_MS).toISOString();
}

/** Venue-zone midnight of the day `days` after the day of `instant`. */
function venueMidnight(instant: number, days: number): string {
  const date = sessionLocalValue(new Date(instant + days * 24 * 60 * 60_000).toISOString()).slice(0, 10);
  return sessionUtcValue(`${date}T00:00`)!;
}

/** Default for an empty sale or offer start: 00:00 today in the venue zone. */
export function defaultSaleStartsAt(): string {
  return venueMidnight(Date.now(), 0);
}

/** Default for the matching sale or offer end: 00:00 of the day after the start. */
export function defaultSaleEndsAt(startsAt: string): string {
  return venueMidnight(Date.parse(startsAt), 1);
}

/** The end after a start change: an empty one stays empty, a default one keeps following the start. */
export function followingEndsAt(previousStart: string | null, previousEnd: string | null, nextStart: string, endFor: (startsAt: string) => string = defaultEndsAt): string | null {
  const followed = Boolean(previousStart && previousEnd && Date.parse(previousEnd) === Date.parse(endFor(previousStart)));
  return followed ? endFor(nextStart) : previousEnd;
}

/** Editable starting suggestion; these offsets are not restrictions on the check-in window. */
export function suggestedCheckin(startsAt: string) {
  const start = Date.parse(startsAt);
  return { checkinOpensAt: new Date(start - 120 * 60_000).toISOString(), checkinClosesAt: new Date(start + 30 * 60_000).toISOString() };
}
