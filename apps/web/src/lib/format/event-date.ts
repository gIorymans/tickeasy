/** Event times are stored in UTC and always shown in the venue time zone (DESIGN.md Content & Voice). */
export const EVENT_TIME_ZONE = "Asia/Ho_Chi_Minh";

export type WeekdayKey = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat";

const WEEKDAY_KEYS: readonly WeekdayKey[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** Calendar parts of an instant in the venue time zone. */
export interface ZonedDateParts {
  year: number;
  /** 1-12 */
  month: number;
  day: number;
  weekday: WeekdayKey;
  /** `YYYY-MM-DD`, used to group events by local day. */
  dateKey: string;
}

// Numeric parts come from a fixed locale so they do not depend on the UI language;
// weekday names are translated through messages because engines disagree on short
// Vietnamese weekday names ("T7" vs "Th 7").
const NUMERIC_PARTS_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: EVENT_TIME_ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  weekday: "short",
});

/**
 * Splits a UTC ISO 8601 timestamp into calendar parts in `Asia/Ho_Chi_Minh`.
 * @param isoUtc e.g. `2026-10-18T12:30:00Z`
 */
export function getZonedDateParts(isoUtc: string): ZonedDateParts {
  const parts = NUMERIC_PARTS_FORMAT.formatToParts(new Date(isoUtc));
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  const year = Number(read("year"));
  const month = Number(read("month"));
  const day = Number(read("day"));
  const weekdayIndex = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(read("weekday"));
  const weekday = WEEKDAY_KEYS[weekdayIndex] ?? "sun";
  const dateKey = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  return { year, month, day, weekday, dateKey };
}
