import { TZDate, tz } from "@date-fns/tz";
import { addDays, endOfDay, endOfMonth, format, getDay, isValid, parse, startOfDay } from "date-fns";
import { EVENT_TIME_ZONE } from "@/lib/format/event-date";
import type { SearchFilters } from "@/types/search";

// Date filters are calendar days at the venue (Asia/Ho_Chi_Minh), sent to the gateway as UTC instants.

const inVenueZone = tz(EVENT_TIME_ZONE);
const DATE_KEY_FORMAT = "yyyy-MM-dd";
// Exactly four year digits without a leading zero: native date inputs report partial years
// ("0202-10-25" while typing 2026) and over-long ones ("202026-10-25"); neither is a real date.
const DATE_KEY_PATTERN = /^[1-9]\d{3}-\d{2}-\d{2}$/;
const SUNDAY = 0;
const SATURDAY = 6;

/** Session start bounds sent to the gateway, UTC ISO 8601; null means unbounded. */
export interface DateBounds {
  startsFrom: string | null;
  startsTo: string | null;
}

/**
 * Returns true for a real calendar date written as `YYYY-MM-DD` (year 1000-9999).
 * @param value raw query string value
 */
export function isDateKey(value: string): boolean {
  if (!DATE_KEY_PATTERN.test(value)) return false;
  const parsed = parse(value, DATE_KEY_FORMAT, new Date());
  return isValid(parsed) && format(parsed, DATE_KEY_FORMAT) === value;
}

/**
 * Current calendar date at the venue, `YYYY-MM-DD`.
 * @param now current instant
 */
export function todayDateKey(now: Date = new Date()): string {
  return format(now, DATE_KEY_FORMAT, { in: inVenueZone });
}

function startOfDateKey(dateKey: string): TZDate {
  const [year = 0, month = 1, day = 1] = dateKey.split("-").map(Number);
  return new TZDate(year, month - 1, day, EVENT_TIME_ZONE);
}

/**
 * Midnight at the venue of a `YYYY-MM-DD` date, as a UTC ISO 8601 instant.
 * @param dateKey date validated by `isDateKey`
 */
export function dateKeyToUtcStart(dateKey: string): string {
  return new Date(startOfDateKey(dateKey).getTime()).toISOString();
}

function toBounds(start: Date | null, end: Date | null): DateBounds {
  return {
    startsFrom: start ? new Date(start.getTime()).toISOString() : null,
    startsTo: end ? new Date(end.getTime()).toISOString() : null,
  };
}

/**
 * Resolves the date filter into session start bounds.
 * "This weekend" is the coming Saturday and Sunday; on a Sunday it is that Sunday only.
 * "This month" runs from today to the last day of the current month.
 * @param filters date part of the search filters
 * @param now current instant
 */
export function resolveDateBounds(
  filters: Pick<SearchFilters, "datePreset" | "dateFrom" | "dateTo">,
  now: Date = new Date(),
): DateBounds {
  const today = startOfDay(now, { in: inVenueZone });

  switch (filters.datePreset) {
    case "today":
      return toBounds(today, endOfDay(today, { in: inVenueZone }));
    case "weekend": {
      const weekday = getDay(today, { in: inVenueZone });
      if (weekday === SUNDAY) return toBounds(today, endOfDay(today, { in: inVenueZone }));
      const saturday = weekday === SATURDAY ? today : addDays(today, SATURDAY - weekday);
      return toBounds(saturday, endOfDay(addDays(saturday, 1), { in: inVenueZone }));
    }
    case "month":
      return toBounds(today, endOfMonth(today, { in: inVenueZone }));
    case null:
      return toBounds(
        filters.dateFrom ? startOfDateKey(filters.dateFrom) : null,
        filters.dateTo ? endOfDay(startOfDateKey(filters.dateTo), { in: inVenueZone }) : null,
      );
  }
}
