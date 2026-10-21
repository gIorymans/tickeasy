"use client";

import { RefundPolicySummary } from "@/components/events/refund-policy-summary";
import { getPolicyIssues, toBuyerRefundPolicy, type PolicyValues } from "@/lib/organization/event-policy";
import { usePolicyCopy } from "./policy-copy";

/** Uses exactly the buyer's wording, withholding incomplete or contradictory draft tiers. */
export function PolicyPreview({ values, cap, className }: { values: PolicyValues; cap: number | null; className?: string }) {
  const t = usePolicyCopy();
  const valid = cap !== null && !getPolicyIssues(values, cap).some((issue) => issue.field.startsWith("refundPolicy"));
  return <section aria-label={t.buyerPreview} className={className}>
    <h3 className="mb-lg text-label-lg">{t.buyerPreview}</h3>
    <div className="flex flex-col gap-md">{valid ? <RefundPolicySummary policy={toBuyerRefundPolicy(values.refundPolicy)} /> : <><p className="text-body-sm text-ink-subtle">{t.invalidPreview}</p><p className="text-label-md">{t.cancellation}</p></>}</div>
  </section>;
}
