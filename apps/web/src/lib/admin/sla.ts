/**
 * SLA countdown in working days (ADMIN_DESIGN.md Components, "Hạn SLA"). Working time counts
 * Monday to Friday in Asia/Ho_Chi_Minh; public holidays are not in any document or parameter
 * yet, so they are not excluded.
 */

/**
 * Below this much working time left, an SLA shows as "due soon". Identity serves no system
 * parameter for it yet, so screens backed by Identity use this default.
 */
export const DEFAULT_SLA_DUE_SOON_HOURS = 24;

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Asia/Ho_Chi_Minh is UTC+7 all year (no daylight saving). */
const VIETNAM_OFFSET_MS = 7 * HOUR_MS;

function isWorkingDay(localDayStart: number): boolean {
  const weekday = new Date(localDayStart).getUTCDay();
  return weekday !== 0 && weekday !== 6;
}

/**
 * Working milliseconds between two instants (`from` before `to`).
 * @param from epoch milliseconds
 * @param to epoch milliseconds
 */
export function workingMsBetween(from: number, to: number): number {
  if (to <= from) return 0;
  let cursor = from + VIETNAM_OFFSET_MS;
  const end = to + VIETNAM_OFFSET_MS;
  let total = 0;
  while (cursor < end) {
    const dayStart = Math.floor(cursor / DAY_MS) * DAY_MS;
    const sliceEnd = Math.min(dayStart + DAY_MS, end);
    if (isWorkingDay(dayStart)) total += sliceEnd - cursor;
    cursor = sliceEnd;
  }
  return total;
}

export type SlaState =
  | { tone: "due"; days: number }
  | { tone: "dueSoon"; hours: number }
  | { tone: "overdue"; unit: "days" | "hours"; value: number };

/**
 * Remaining (or exceeded) working time of a deadline.
 * @param dueAtIso deadline, UTC ISO 8601
 * @param nowMs current time, read once when the page loads (no live countdown)
 * @param dueSoonHours system parameter: below this much working time the SLA is "due soon"
 */
export function getSlaState(dueAtIso: string, nowMs: number, dueSoonHours: number): SlaState {
  const dueMs = Date.parse(dueAtIso);
  if (dueMs > nowMs) {
    const left = workingMsBetween(nowMs, dueMs);
    if (left < dueSoonHours * HOUR_MS) return { tone: "dueSoon", hours: Math.max(1, Math.ceil(left / HOUR_MS)) };
    return { tone: "due", days: Math.floor(left / DAY_MS) };
  }
  const late = workingMsBetween(dueMs, nowMs);
  if (late < DAY_MS) return { tone: "overdue", unit: "hours", value: Math.max(1, Math.ceil(late / HOUR_MS)) };
  return { tone: "overdue", unit: "days", value: Math.floor(late / DAY_MS) };
}

/**
 * Deadline that lies `businessDays` working days after `fromMs` (used by mocks to stamp SLAs).
 * @returns epoch milliseconds
 */
export function addWorkingDays(fromMs: number, businessDays: number): number {
  let remaining = businessDays * DAY_MS;
  let cursor = fromMs;
  while (remaining > 0) {
    const local = cursor + VIETNAM_OFFSET_MS;
    const dayStart = Math.floor(local / DAY_MS) * DAY_MS;
    const sliceEnd = dayStart + DAY_MS;
    const slice = sliceEnd - local;
    if (isWorkingDay(dayStart)) {
      if (slice >= remaining) return cursor + remaining;
      remaining -= slice;
    }
    cursor += slice;
  }
  return cursor;
}
