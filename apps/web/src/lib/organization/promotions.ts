import type { GroupOfferValues, OrgVoucherDto, PromotionStatus, VoucherValues } from "@/types/org-promotions";
import type { OrgEventState } from "@/types/organization";

/** Draft fields are nullable while users enter values; saved records are validated first. */
export function emptyVoucher(): VoucherValues {
  return { code: "", discount_type: "PERCENTAGE", discount_value: null, max_discount_amount: null, valid_from: null, valid_until: null, max_usage: null, per_account_limit: 1, minimum_order_amount: 0, scope: "EVENT", ticket_class_ids: [], exclude_automatic_offers: false };
}

export type PromotionIssue = "codeRequired" | "dateRequired" | "positive" | "percentage" | "nonnegative" | "interval" | "classes" | "usage" | "quantity" | "groupPercentage";
const positive = (value: number | null): value is number => value !== null && Number.isSafeInteger(value) && value > 0;
const nonnegative = (value: number | null): value is number => value !== null && Number.isSafeInteger(value) && value >= 0;

/** Validate money as whole VND, dates as ordered UTC instants and usage against redeemed orders. */
export function voucherIssues(value: VoucherValues, classIds: string[], used = 0): Partial<Record<keyof VoucherValues, PromotionIssue>> {
  const issues: ReturnType<typeof voucherIssues> = {};
  if (!value.code.trim() || value.code.trim().length > 50) issues.code = "codeRequired";
  if (!positive(value.discount_value)) issues.discount_value = "positive";
  else if (value.discount_type === "PERCENTAGE" && value.discount_value > 100) issues.discount_value = "percentage";
  if (value.discount_type === "PERCENTAGE" && !positive(value.max_discount_amount)) issues.max_discount_amount = "positive";
  if (!value.valid_from || !Number.isFinite(Date.parse(value.valid_from))) issues.valid_from = "dateRequired";
  if (!value.valid_until || !Number.isFinite(Date.parse(value.valid_until))) issues.valid_until = "dateRequired";
  else if (value.valid_from && Date.parse(value.valid_until) <= Date.parse(value.valid_from)) issues.valid_until = "interval";
  if (!positive(value.max_usage)) issues.max_usage = "positive";
  else if (value.max_usage < used) issues.max_usage = "usage";
  if (!positive(value.per_account_limit)) issues.per_account_limit = "positive";
  else if (value.max_usage !== null && value.per_account_limit > value.max_usage) issues.per_account_limit = "usage";
  if (!nonnegative(value.minimum_order_amount)) issues.minimum_order_amount = "nonnegative";
  if (value.scope === "TICKET_CLASSES" && (!value.ticket_class_ids.length || value.ticket_class_ids.some((id) => !classIds.includes(id)))) issues.ticket_class_ids = "classes";
  return issues;
}

/** Event suspension takes precedence over automatic voucher availability. */
export function voucherStatus(value: OrgVoucherDto, eventState: OrgEventState, now: number): PromotionStatus {
  if (["SALE_PAUSED", "CANCELLED"].includes(eventState)) return "PAUSED";
  if (value.valid_until && Date.parse(value.valid_until) < now) return "EXPIRED";
  if (value.max_usage !== null && value.used_count >= value.max_usage) return "EXHAUSTED";
  if (value.publication === "DRAFT") return "DRAFT";
  if (!value.is_active) return "PAUSED";
  if (value.valid_from && Date.parse(value.valid_from) > now) return "DRAFT";
  return "ACTIVE";
}

/** Discounts cannot exceed the eligible paid ticket subtotal; free-only orders are excluded. */
export function promotionDiscount(subtotal: number, type: VoucherValues["discount_type"], amount: number | null, cap: number | null = null): number {
  if (!Number.isSafeInteger(subtotal) || subtotal <= 0 || !positive(amount)) return 0;
  const discount = type === "PERCENTAGE" ? Math.floor(subtotal * Math.min(amount, 100) / 100) : amount;
  return Math.min(subtotal, discount, type === "PERCENTAGE" && cap !== null ? Math.max(0, cap) : subtotal);
}

/** Group quantities must be reachable within the ticket class's per-order limit. */
export function groupOfferIssues(value: GroupOfferValues, maxPerOrder: number): Partial<Record<keyof GroupOfferValues, PromotionIssue>> {
  const issues: ReturnType<typeof groupOfferIssues> = {};
  if (!value.ticket_class_id) issues.ticket_class_id = "classes";
  if (!positive(value.minimum_quantity) || value.minimum_quantity < 2 || value.minimum_quantity > maxPerOrder) issues.minimum_quantity = "quantity";
  if (!positive(value.discount_value)) issues.discount_value = "positive";
  else if (value.discount_type === "PERCENTAGE" && value.discount_value >= 100) issues.discount_value = "groupPercentage";
  return issues;
}
