import { TZDate } from "@date-fns/tz";
import { addDays, differenceInCalendarDays, endOfMonth, format, isValid, parse, startOfMonth, subMonths } from "date-fns";
import { EVENT_TIME_ZONE } from "@/lib/format/event-date";
import type { DashboardPeriod } from "@/types/admin";

export const DASHBOARD_PERIODS: readonly DashboardPeriod[] = ["7d", "30d", "month", "custom"];
/** Longest custom period, so the chart stays readable and the query cheap. */
export const DASHBOARD_MAX_DAYS = 366;
/** Beyond this many days the GMV line shows weeks instead of days. */
export const DASHBOARD_DAILY_MAX_DAYS = 92;

const DAY_PATTERN = "yyyy-MM-dd";

export interface DayRange {
  from: string;
  to: string;
}

/** Today in the venue time zone, as yyyy-MM-dd. */
export function todayInVenue(nowMs: number = Date.now()): string {
  return format(new TZDate(nowMs, EVENT_TIME_ZONE), DAY_PATTERN);
}

/** Parses a yyyy-MM-dd day; null when it is not a real date. */
export function parseDay(day: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const date = parse(day, DAY_PATTERN, new Date(2000, 0, 1));
  return isValid(date) && format(date, DAY_PATTERN) === day ? date : null;
}

export const formatDay = (date: Date): string => format(date, DAY_PATTERN);

export function shiftDay(day: string, days: number): string {
  const date = parseDay(day);
  return date ? formatDay(addDays(date, days)) : day;
}

/** Number of days in an inclusive range. */
export function rangeLength(range: DayRange): number {
  const from = parseDay(range.from);
  const to = parseDay(range.to);
  return from && to ? differenceInCalendarDays(to, from) + 1 : 0;
}

export type CustomRangeError = "invalidDate" | "fromAfterTo" | "future" | "tooLong";

/** Why a custom range cannot be used, or null when it can. */
export function validateCustomRange(range: DayRange, today: string): CustomRangeError | null {
  if (!parseDay(range.from) || !parseDay(range.to)) return "invalidDate";
  if (range.from > range.to) return "fromAfterTo";
  if (range.to > today) return "future";
  if (rangeLength(range) > DASHBOARD_MAX_DAYS) return "tooLong";
  return null;
}

/**
 * Days covered by a period, ending today. "Tháng này" runs from the 1st to today.
 * @returns null for a custom range that is missing or invalid
 */
export function resolvePeriod(period: DashboardPeriod, today: string, custom?: DayRange): DayRange | null {
  const todayDate = parseDay(today);
  if (!todayDate) return null;
  switch (period) {
    case "7d":
      return { from: shiftDay(today, -6), to: today };
    case "30d":
      return { from: shiftDay(today, -29), to: today };
    case "month":
      return { from: formatDay(startOfMonth(todayDate)), to: today };
    case "custom":
      return custom && !validateCustomRange(custom, today) ? custom : null;
  }
}

/**
 * The period compared against: the same days of last month for "Tháng này" (cut at its last day),
 * otherwise the same number of days just before.
 */
export function previousRange(period: DashboardPeriod, range: DayRange): DayRange {
  const from = parseDay(range.from);
  if (period === "month" && from) {
    const start = subMonths(from, 1);
    const length = rangeLength(range);
    const end = addDays(start, length - 1);
    const monthEnd = endOfMonth(start);
    return { from: formatDay(start), to: formatDay(end > monthEnd ? monthEnd : end) };
  }
  const length = rangeLength(range);
  return { from: shiftDay(range.from, -length), to: shiftDay(range.from, -1) };
}

export function isDashboardPeriod(value: string | null): value is DashboardPeriod {
  return DASHBOARD_PERIODS.some((period) => period === value);
}
