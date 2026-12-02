import type { SystemParameterGroup, SystemParameterKey } from "@/types/admin";

/**
 * How a value is typed and shown: "2 ngày làm việc", "14 ngày", "900 giây", "80%", "2,2%",
 * "1.000 ₫", "10 vé", "5.000 người".
 */
export type SystemParameterUnit =
  | "businessDays"
  | "days"
  | "seconds"
  | "minutes"
  | "tickets"
  | "people"
  | "percent"
  | "basisPoints"
  | "money";

export interface SystemParameterField {
  key: SystemParameterKey;
  group: SystemParameterGroup;
  unit: SystemParameterUnit;
  /** Valid range, in the stored unit (basis points for `basisPoints`). */
  min: number;
  max: number;
  /** Counted in working days after D, shown as "D+3". */
  afterD?: boolean;
}

/**
 * Fields of the system parameters screen, in screen order. Keys, groups and ranges mirror the
 * services: Identity `review`, Catalog `finance` and `operations`, Analytics `settlement`
 * (`.be-completion/briefs/b0-decision.md`).
 */
export const SYSTEM_PARAMETER_FIELDS: readonly SystemParameterField[] = [
  { key: "organizerApplicationSlaBusinessDays", group: "REVIEW", unit: "businessDays", min: 1, max: 10 },
  { key: "supplementDeadlineDays", group: "REVIEW", unit: "days", min: 1, max: 60 },
  { key: "supplementReminderDays", group: "REVIEW", unit: "days", min: 0, max: 30 },
  { key: "invitationExpiryDays", group: "REVIEW", unit: "days", min: 1, max: 30 },
  { key: "buyerCancellationMaxRefundRateBp", group: "FINANCE", unit: "basisPoints", min: 0, max: 10_000 },
  { key: "reservationTtlSeconds", group: "OPERATIONS", unit: "seconds", min: 60, max: 3_600 },
  { key: "maxTicketsPerOrderDefault", group: "OPERATIONS", unit: "tickets", min: 1, max: 50 },
  { key: "waitingRoomThreshold", group: "OPERATIONS", unit: "people", min: 100, max: 1_000_000 },
  { key: "checkinWindowBeforeMinutes", group: "OPERATIONS", unit: "minutes", min: 15, max: 1_440 },
  { key: "checkinWindowAfterMinutes", group: "OPERATIONS", unit: "minutes", min: 0, max: 1_440 },
  { key: "eventReviewSlaBusinessDays", group: "OPERATIONS", unit: "businessDays", min: 1, max: 10 },
  { key: "settlementReminderBusinessDays", group: "SETTLEMENT", unit: "businessDays", min: 0, max: 30 },
  { key: "payoutDeadlineBusinessDays", group: "SETTLEMENT", unit: "businessDays", min: 1, max: 60, afterD: true },
];

export const SYSTEM_PARAMETER_GROUPS: readonly SystemParameterGroup[] = ["REVIEW", "FINANCE", "OPERATIONS", "SETTLEMENT"];

export function fieldsOfGroup(group: SystemParameterGroup): SystemParameterField[] {
  return SYSTEM_PARAMETER_FIELDS.filter((field) => field.group === group);
}

export function fieldOf(key: SystemParameterKey): SystemParameterField {
  const field = SYSTEM_PARAMETER_FIELDS.find((item) => item.key === key);
  if (!field) throw new Error(`Unknown system parameter ${key}`);
  return field;
}

export type SystemParameterErrorCode = "required" | "invalid" | "outOfRange" | "reminderNotBeforeDeadline";

/**
 * Stored number from what the admin typed: whole numbers for days, money ("10.000" → 10000),
 * counts and durations; up to two decimals for a basis-point rate ("2,2" → 220 bp). Null when
 * empty, NaN when not a number of that shape.
 */
export function parseSystemParameter(unit: SystemParameterUnit, text: string): number | null {
  const value = text.trim();
  if (!value) return null;
  if (unit === "basisPoints") {
    const normalized = value.replace(",", ".");
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(normalized)) return Number.NaN;
    return Math.round(Number(normalized) * 100);
  }
  const digits = unit === "money" ? value.replace(/[.\s]/g, "") : value;
  return /^\d{1,7}$/.test(digits) ? Number(digits) : Number.NaN;
}

/** Input text from a stored number: 220 bp → "2,2" (vi); 10000 ₫ → "10.000". */
export function formatSystemParameterInput(unit: SystemParameterUnit, value: number, locale: string): string {
  if (unit === "basisPoints") {
    const text = String(value / 100);
    return locale === "vi" ? text.replace(".", ",") : text;
  }
  if (unit === "money") return new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US").format(value);
  return String(value);
}

export interface SystemParameterError {
  code: SystemParameterErrorCode;
  min?: number;
  max?: number;
}

/**
 * Errors of one group, keyed by field: each value in range and, in the review group, the reminder
 * before the supplement deadline (the rule the services validate as well).
 * @param values the group's values after the edit; missing or NaN where the text is not valid
 */
export function validateSystemParameterGroup(
  group: SystemParameterGroup,
  values: Partial<Record<SystemParameterKey, number | null>>,
): Partial<Record<SystemParameterKey, SystemParameterError>> {
  const errors: Partial<Record<SystemParameterKey, SystemParameterError>> = {};
  fieldsOfGroup(group).forEach((field) => {
    const value = values[field.key];
    if (value === null || value === undefined) errors[field.key] = { code: "required" };
    else if (Number.isNaN(value)) errors[field.key] = { code: "invalid" };
    else if (value < field.min || value > field.max) errors[field.key] = { code: "outOfRange", min: field.min, max: field.max };
  });
  if (group === "REVIEW") {
    const valid = (key: SystemParameterKey) => (errors[key] ? null : (values[key] ?? null));
    const reminder = valid("supplementReminderDays");
    const deadline = valid("supplementDeadlineDays");
    if (reminder !== null && deadline !== null && reminder >= deadline) errors.supplementReminderDays = { code: "reminderNotBeforeDeadline" };
  }
  return errors;
}
