import { z } from "zod";
import type { RefundPolicy } from "@/types/event-detail";

const refundTierSchema = z.object({
  id: z.string(),
  minHoursBeforeSession: z.number().nullable(),
  refundRateBp: z.number().nullable(),
});

/** Draft-only sales options; catalog does not yet define persistence for these optional settings. */
export const salesPolicySchema = z.object({
  maxTicketsPerAccount: z.number().nullable(),
  waitingRoomEnabled: z.boolean(),
  recipientIdentityRequired: z.boolean(),
});

/** Editable catalog refund policy; versions are assigned when the event is approved. */
export const refundPolicySchema = z.object({
  type: z.enum(["NON_REFUNDABLE", "TIERED"]),
  tiers: z.array(refundTierSchema),
});

export type DraftRefundPolicy = z.infer<typeof refundPolicySchema>;
export type DraftRefundTier = DraftRefundPolicy["tiers"][number];

export interface EventPolicyConfig {
  buyerCancellationMaxRefundRateBp: number;
  refundPolicyConfigVersion: string;
  fees: { estimatedFeeRateBp: number; gatewayPaymentFeeRateBp: number } | null;
  currency: "VND";
}

export interface PolicyValues {
  saleStartAt: string | null;
  saleEndAt: string | null;
  salesPolicy: z.infer<typeof salesPolicySchema>;
  refundPolicy: DraftRefundPolicy;
}

export type PolicyIssueKey = "required" | "saleOrder" | "accountInteger" | "tierRequired" | "daysInteger" | "rateRange" | "tierOrder" | "rateOrder" | "ticketWindow";
export type PolicyIssue = { field: string; key: PolicyIssueKey };

/** Checks required windows and decreasing refund tiers without silently sorting user input. */
export function getPolicyIssues(values: PolicyValues, maxRefundRateBp: number | null): PolicyIssue[] {
  const issues: PolicyIssue[] = [];
  if (!values.saleStartAt) issues.push({ field: "saleStartAt", key: "required" });
  if (!values.saleEndAt) issues.push({ field: "saleEndAt", key: "required" });
  if (values.saleStartAt && values.saleEndAt && Date.parse(values.saleEndAt) <= Date.parse(values.saleStartAt)) issues.push({ field: "saleEndAt", key: "saleOrder" });
  const limit = values.salesPolicy.maxTicketsPerAccount;
  if (limit !== null && (!Number.isSafeInteger(limit) || limit < 1)) issues.push({ field: "salesPolicy.maxTicketsPerAccount", key: "accountInteger" });
  if (values.refundPolicy.type !== "TIERED") return issues;
  if (!values.refundPolicy.tiers.length) issues.push({ field: "refundPolicy.tiers", key: "tierRequired" });
  values.refundPolicy.tiers.forEach((tier, index, tiers) => {
    const field = `refundPolicy.tiers.${index}`;
    const hours = tier.minHoursBeforeSession;
    const rate = tier.refundRateBp;
    if (hours === null || !Number.isSafeInteger(hours / 24) || hours <= 0) issues.push({ field: `${field}.minHoursBeforeSession`, key: "daysInteger" });
    if (rate === null || !Number.isSafeInteger(rate) || rate < 1 || (maxRefundRateBp !== null && rate > maxRefundRateBp)) issues.push({ field: `${field}.refundRateBp`, key: "rateRange" });
    const previous = tiers[index - 1];
    if (!previous) return;
    if (hours !== null && previous.minHoursBeforeSession !== null && hours >= previous.minHoursBeforeSession) issues.push({ field: `${field}.minHoursBeforeSession`, key: "tierOrder" });
    if (rate !== null && previous.refundRateBp !== null && rate >= previous.refundRateBp) issues.push({ field: `${field}.refundRateBp`, key: "rateOrder" });
  });
  return issues;
}

/** Maps catalog basis points and hours to the buyer view model only after validation. */
export function toBuyerRefundPolicy(policy: DraftRefundPolicy): RefundPolicy {
  return policy.type === "NON_REFUNDABLE" ? { type: "NO_REFUND" } : {
    type: "TIME_BASED", tiers: policy.tiers.map((tier) => ({ minDaysBefore: (tier.minHoursBeforeSession ?? 0) / 24, refundPercent: (tier.refundRateBp ?? 0) / 100 })),
  };
}

/** Integer VND fee estimate; final gateway fees are recorded from the payment provider. */
export function estimateTicketFees(price: number, fees: NonNullable<EventPolicyConfig["fees"]>) {
  const platform = Math.round(price * fees.estimatedFeeRateBp / 10_000);
  const gateway = Math.round(price * fees.gatewayPaymentFeeRateBp / 10_000);
  return { price, platform, gateway, net: price - platform - gateway };
}
