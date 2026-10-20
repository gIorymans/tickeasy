import { EVENT_TIME_ZONE } from "@/lib/format/event-date";

/** One session to put in the buyer's calendar. Texts are already in the UI language. */
export interface CalendarEntry {
  /** Stable id, so importing the file twice updates the same calendar entry. */
  uid: string;
  title: string;
  /** UTC ISO 8601. */
  startsAt: string;
  endsAt: string;
  location: string;
  description: string;
}

const GOOGLE_CALENDAR_URL = "https://calendar.google.com/calendar/render";
/** RFC 5545 3.1: content lines are folded at 75 octets. */
const MAX_LINE_OCTETS = 75;

/** `20261018T123000Z`: the UTC form both iCalendar and Google Calendar accept. */
function toUtcStamp(isoUtc: string | Date): string {
  return new Date(isoUtc).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** RFC 5545 3.3.11 text escaping. */
function escapeText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Folds a content line at 75 octets without splitting a multi-byte character. */
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  let octets = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    // Continuation lines start with a space, which counts towards their 75 octets.
    const limit = parts.length === 0 ? MAX_LINE_OCTETS : MAX_LINE_OCTETS - 1;
    if (octets + size > limit) {
      parts.push(current);
      current = "";
      octets = 0;
    }
    current += char;
    octets += size;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

/**
 * iCalendar file (RFC 5545) with one event for the session, for "Tải tệp lịch (.ics)".
 * @param stampedAt creation time of the file (`DTSTAMP`)
 */
export function buildIcsFile(entry: CalendarEntry, stampedAt: Date): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Tickeasy//Ticket order//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${entry.uid}`,
    `DTSTAMP:${toUtcStamp(stampedAt)}`,
    `DTSTART:${toUtcStamp(entry.startsAt)}`,
    `DTEND:${toUtcStamp(entry.endsAt)}`,
    `SUMMARY:${escapeText(entry.title)}`,
    `LOCATION:${escapeText(entry.location)}`,
    `DESCRIPTION:${escapeText(entry.description)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}

/** "Add to Google Calendar" link prefilled with the session, shown in the venue time zone. */
export function googleCalendarUrl(entry: CalendarEntry): string {
  const query = new URLSearchParams({
    action: "TEMPLATE",
    text: entry.title,
    dates: `${toUtcStamp(entry.startsAt)}/${toUtcStamp(entry.endsAt)}`,
    location: entry.location,
    details: entry.description,
    ctz: EVENT_TIME_ZONE,
  });
  return `${GOOGLE_CALENDAR_URL}?${query}`;
}
