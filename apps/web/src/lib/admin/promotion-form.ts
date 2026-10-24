import type { PromotionInput } from "@/types/admin";

/** Upper-case letters and digits, 4 to 30 characters: "TICKEASY10", "TET2027". */
export const PROMOTION_CODE_PATTERN = /^[A-Z0-9]{4,30}$/;
export const PROMOTION_PERCENT_MAX = 100;

export type PromotionFieldError =
  | "codeRequired"
  | "codeInvalid"
  | "codeTaken"
  | "codeLocked"
  | "discountRequired"
  | "percentInvalid"
  | "amountInvalid"
  | "capRequired"
  | "capInvalid"
  | "scopeTargetsRequired"
  | "validFromRequired"
  | "validUntilRequired"
  | "validUntilBeforeFrom"
  | "validUntilPast"
  | "maxUsageInvalid"
  | "maxUsageBelowUsed"
  | "perAccountInvalid"
  | "minOrderInvalid";

export type PromotionFormErrors = Partial<Record<keyof PromotionInput, PromotionFieldError>>;

/** Rejection of a save by the server, carrying the same field errors as the form. */
export class PromotionValidationError extends Error {
  constructor(readonly errors: PromotionFormErrors) {
    super("Promotion validation failed");
    this.name = "PromotionValidationError";
  }
}

const isPositiveInteger = (value: number | null): value is number =>
  value !== null && Number.isInteger(value) && value > 0;

/** Code as stored: trimmed and upper case. */
export function normalizePromotionCode(code: string): string {
  return code.trim().toUpperCase();
}

interface ValidationContext {
  /** True when another voucher already uses the code. */
  isCodeTaken: (code: string) => boolean;
  /** Uses so far when editing; the total cannot go below it. */
  usedCount: number;
  /** Set when publishing: a live voucher must end in the future. */
  nowMs?: number;
}

/**
 * Rules of TASK 17.2 and business rule 1.2 / 3.1: unique code, a percentage needs a cap, the end
 * comes after the start, usage limits are positive whole numbers.
 */
export function validatePromotionInput(input: PromotionInput, context: ValidationContext): PromotionFormErrors {
  const errors: PromotionFormErrors = {};
  const code = normalizePromotionCode(input.code);
  if (!code) errors.code = "codeRequired";
  else if (!PROMOTION_CODE_PATTERN.test(code)) errors.code = "codeInvalid";
  else if (context.isCodeTaken(code)) errors.code = "codeTaken";

  if (input.discount_value === null) errors.discount_value = "discountRequired";
  else if (input.discount_type === "PERCENTAGE") {
    if (!Number.isInteger(input.discount_value) || input.discount_value < 1 || input.discount_value > PROMOTION_PERCENT_MAX) {
      errors.discount_value = "percentInvalid";
    }
  } else if (!isPositiveInteger(input.discount_value)) {
    errors.discount_value = "amountInvalid";
  }

  if (input.discount_type === "PERCENTAGE") {
    if (input.max_discount === null) errors.max_discount = "capRequired";
    else if (!isPositiveInteger(input.max_discount)) errors.max_discount = "capInvalid";
  }

  if (input.scope_type !== "ALL" && input.scope_target_ids.length === 0) errors.scope_target_ids = "scopeTargetsRequired";

  const from = Date.parse(input.valid_from);
  const until = Date.parse(input.valid_until);
  if (!input.valid_from || Number.isNaN(from)) errors.valid_from = "validFromRequired";
  if (!input.valid_until || Number.isNaN(until)) errors.valid_until = "validUntilRequired";
  else if (!Number.isNaN(from) && until <= from) errors.valid_until = "validUntilBeforeFrom";
  else if (context.nowMs !== undefined && until <= context.nowMs) errors.valid_until = "validUntilPast";

  if (!isPositiveInteger(input.max_usage)) errors.max_usage = "maxUsageInvalid";
  else if (input.max_usage < context.usedCount) errors.max_usage = "maxUsageBelowUsed";

  if (!isPositiveInteger(input.per_account_limit)) errors.per_account_limit = "perAccountInvalid";

  if (input.min_order_value === null || !Number.isInteger(input.min_order_value) || input.min_order_value < 0) {
    errors.min_order_value = "minOrderInvalid";
  }
  return errors;
}
