import type { SystemParameterGroup, SystemParameterKey, SystemParameterValuesDto } from "@/types/admin";

/** How a value is typed and shown: "2 ngày làm việc", "14 ngày", "80%", "2,2%", "1.000 ₫". */
export type SystemParameterUnit = "businessDays" | "days" | "percent" | "basisPoints" | "money";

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
 * Fields of the system parameters screen (TASK 19), in screen order. Ranges keep each value
 * workable: the refund cap stays at or under 80% so the penalty always covers the gateway and
 * platform fees (pricing rule 5), and the sandbox fee mirrors MoMo's usual percent + fixed fee.
 */
export const SYSTEM_PARAMETER_FIELDS: readonly SystemParameterField[] = [
  { key: "organizer_application_sla_business_days", group: "REVIEW", unit: "businessDays", min: 1, max: 10 },
  { key: "supplement_deadline_days", group: "REVIEW", unit: "days", min: 3, max: 60 },
  { key: "supplement_reminder_days", group: "REVIEW", unit: "days", min: 1, max: 30 },
  { key: "invitation_expiry_days", group: "REVIEW", unit: "days", min: 1, max: 30 },
  { key: "refund_max_percent", group: "FINANCE", unit: "percent", min: 0, max: 80 },
  { key: "settlement_report_business_days", group: "FINANCE", unit: "businessDays", min: 1, max: 10, afterD: true },
  { key: "payout_deadline_business_days", group: "FINANCE", unit: "businessDays", min: 2, max: 30, afterD: true },
  { key: "sandbox_gateway_fee_bp", group: "FINANCE", unit: "basisPoints", min: 0, max: 500 },
  { key: "sandbox_gateway_fixed_fee", group: "FINANCE", unit: "money", min: 0, max: 50_000 },
];

export const SYSTEM_PARAMETER_GROUPS: readonly SystemParameterGroup[] = ["REVIEW", "FINANCE"];

export function fieldsOfGroup(group: SystemParameterGroup): SystemParameterField[] {
  return SYSTEM_PARAMETER_FIELDS.filter((field) => field.group === group);
}

export function fieldOf(key: SystemParameterKey): SystemParameterField {
  const field = SYSTEM_PARAMETER_FIELDS.find((item) => item.key === key);
  if (!field) throw new Error(`Unknown system parameter ${key}`);
  return field;
}

export type SystemParameterErrorCode =
  | "required"
  | "invalid"
  | "outOfRange"
  | "reminderNotBeforeDeadline"
  | "payoutNotAfterReport";

/**
 * Stored number from what the admin typed: whole numbers for days, percents and money ("10.000"
 * → 10000), up to two decimals for the sandbox percent ("2,2" → 220 bp). Null when empty, NaN
 * when not a number of that shape.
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
 * Errors of one group, keyed by field: each value in range, the reminder before the supplement
 * deadline, and the payout deadline after the settlement report.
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
  const valid = (key: SystemParameterKey) => (errors[key] ? null : (values[key] ?? null));
  if (group === "REVIEW") {
    const reminder = valid("supplement_reminder_days");
    const deadline = valid("supplement_deadline_days");
    if (reminder !== null && deadline !== null && reminder >= deadline) errors.supplement_reminder_days = { code: "reminderNotBeforeDeadline" };
  } else {
    const report = valid("settlement_report_business_days");
    const payout = valid("payout_deadline_business_days");
    if (report !== null && payout !== null && payout <= report) errors.payout_deadline_business_days = { code: "payoutNotAfterReport" };
  }
  return errors;
}

/** Server rejection of a save, with the errors per field. */
export class SystemParameterValidationError extends Error {
  constructor(readonly errors: Partial<Record<SystemParameterKey, SystemParameterError>>) {
    super("System parameter validation failed");
    this.name = "SystemParameterValidationError";
  }
}

/** Values of a group picked from the full set. */
export function groupValues(group: SystemParameterGroup, values: SystemParameterValuesDto): Partial<SystemParameterValuesDto> {
  return Object.fromEntries(fieldsOfGroup(group).map((field) => [field.key, values[field.key]]));
}
