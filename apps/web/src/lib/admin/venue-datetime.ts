import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { EVENT_TIME_ZONE } from "@/lib/format/event-date";

/**
 * Value for an `<input type="datetime-local">` in Asia/Ho_Chi_Minh, so the admin sees Vietnam time
 * whatever the computer's time zone. Empty for an empty or invalid date.
 * @param isoUtc UTC ISO 8601
 */
export function toVenueDateTimeInput(isoUtc: string): string {
  if (!isoUtc || Number.isNaN(Date.parse(isoUtc))) return "";
  return format(new TZDate(isoUtc, EVENT_TIME_ZONE), "yyyy-MM-dd'T'HH:mm");
}

/**
 * UTC ISO 8601 from a `datetime-local` value read as Asia/Ho_Chi_Minh time; empty when incomplete.
 * @param value "2026-11-11T00:00"
 */
export function fromVenueDateTimeInput(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return "";
  const [, year, month, day, hour, minute] = match.map(Number);
  return new TZDate(year, month - 1, day, hour, minute, EVENT_TIME_ZONE).toISOString();
}
