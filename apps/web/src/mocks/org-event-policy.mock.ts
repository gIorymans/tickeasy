import type { ApiResponse } from "@/lib/api/types";
import type { EventPolicyConfig } from "@/lib/organization/event-policy";

/** Catalog FINANCE_DEFAULTS projection; fees are removed for event managers by the adapter. */
export const ORG_EVENT_POLICY_CONFIG: ApiResponse<EventPolicyConfig> = {
  data: {
    buyerCancellationMaxRefundRateBp: 8000,
    refundPolicyConfigVersion: "refund-policy-v1",
    fees: { estimatedFeeRateBp: 500, gatewayPaymentFeeRateBp: 200, ticketTypes: null },
    currency: "VND",
  },
  meta: {},
};
