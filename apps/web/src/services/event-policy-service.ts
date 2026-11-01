import { API_PATHS, isMockApiDomain } from "@/config/api";
import { ApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import type { ApiResponse } from "@/lib/api/types";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import type { EventPolicyConfig } from "@/lib/organization/event-policy";
import { ORG_EVENT_POLICY_CONFIG } from "@/mocks/org-event-policy.mock";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";
import type { LocalizedTextDto } from "@/types/catalog";

interface SalesPolicyDto {
  maxTicketsPerAccount: number | null;
  waitingRoomEnabled: boolean;
  recipientIdentityRequired: boolean;
  saleStartAt: string | null;
  saleEndAt: string | null;
}

interface RefundPolicyDto {
  type: "NON_REFUNDABLE" | "TIERED";
  configVersion: string | null;
  tiers: { minHoursBeforeSession: number; refundRateBp: number }[];
  /** Null while the platform finance configuration is missing. */
  maxRefundRateBp: number | null;
}

interface FeeBreakdownDto { price: number; platformFee: number; gatewayFee: number; netAmount: number }

interface FeePreviewDto {
  platformFeeRateBp: number;
  gatewayPaymentFeeRateBp: number;
  ticketTypes: { ticketTypeId: string; name: LocalizedTextDto; listPrice: FeeBreakdownDto }[];
}

const JSON_HEADERS = { "Content-Type": "application/json" };
const policyPath = (eventId: string, resource: "sales-policy" | "refund-policy" | "fee-preview") =>
  `${API_PATHS.orgEvents}/${encodeURIComponent(eventId)}/${resource}`;
const configUnavailable = () => new ApiError("CATALOG_FINANCE_CONFIG_UNAVAILABLE", "Event policy configuration is unavailable", 503);

/**
 * Refund ceiling and, for roles that see finance, the fee split of the saved ticket classes.
 * @param eventId "new" before the event exists: the configuration is read per event
 * @throws ApiError `CATALOG_FINANCE_CONFIG_UNAVAILABLE` when the platform has no ceiling configured
 */
export async function fetchEventPolicyConfig(eventId: string, canViewFinance: boolean, signal?: AbortSignal): Promise<ApiResponse<EventPolicyConfig>> {
  if (isMockApiDomain("org-events")) {
    return withMockLatency(() => {
      // Local QA can exercise missing configuration and retry without changing saved form data.
      if (readMockCookie("tickeasy_mock_policy_config") === "error") throw new Error("EVENT_POLICY_CONFIG_UNAVAILABLE");
      const response = structuredClone(ORG_EVENT_POLICY_CONFIG);
      if (!canViewFinance) response.data.fees = null;
      return response;
    }, signal);
  }
  if (eventId === "new") throw configUnavailable();
  const [refund, fees] = await Promise.all([
    apiRequest<RefundPolicyDto>(policyPath(eventId, "refund-policy"), { signal }),
    // The catalog answers 403 for the other roles, so they do not ask.
    canViewFinance ? apiRequest<FeePreviewDto>(policyPath(eventId, "fee-preview"), { signal }) : null,
  ]);
  if (refund.data.maxRefundRateBp === null) throw configUnavailable();
  return {
    data: {
      buyerCancellationMaxRefundRateBp: refund.data.maxRefundRateBp,
      refundPolicyConfigVersion: refund.data.configVersion ?? "",
      fees: fees && {
        estimatedFeeRateBp: fees.data.platformFeeRateBp,
        gatewayPaymentFeeRateBp: fees.data.gatewayPaymentFeeRateBp,
        ticketTypes: fees.data.ticketTypes.map((ticket) => ({
          id: ticket.ticketTypeId,
          name: ticket.name,
          estimate: { price: ticket.listPrice.price, platform: ticket.listPrice.platformFee, gateway: ticket.listPrice.gatewayFee, net: ticket.listPrice.netAmount },
        })),
      },
      currency: "VND",
    },
    meta: {},
  };
}

/** Saved policies in the shape of the creator form. */
export async function fetchEventPolicyValues(eventId: string): Promise<Pick<EventDraftValues, "salesPolicy" | "refundPolicy" | "saleStartAt" | "saleEndAt">> {
  const [sales, refund] = await Promise.all([
    apiRequest<SalesPolicyDto>(policyPath(eventId, "sales-policy")),
    apiRequest<RefundPolicyDto>(policyPath(eventId, "refund-policy")),
  ]);
  return {
    saleStartAt: sales.data.saleStartAt,
    saleEndAt: sales.data.saleEndAt,
    salesPolicy: {
      maxTicketsPerAccount: sales.data.maxTicketsPerAccount,
      waitingRoomEnabled: sales.data.waitingRoomEnabled,
      recipientIdentityRequired: sales.data.recipientIdentityRequired,
    },
    refundPolicy: {
      type: refund.data.type,
      tiers: refund.data.tiers.map((tier) => ({ id: crypto.randomUUID(), ...tier })),
    },
  };
}

/** Saves the policy step. One at a time: both writes bump the same event revision. */
export async function saveEventPolicies(eventId: string, values: EventDraftValues): Promise<void> {
  await apiRequest<SalesPolicyDto>(policyPath(eventId, "sales-policy"), {
    method: "PUT",
    headers: JSON_HEADERS,
    body: JSON.stringify({ ...values.salesPolicy, saleStartAt: values.saleStartAt, saleEndAt: values.saleEndAt }),
  });
  const { type, tiers } = values.refundPolicy;
  await apiRequest<RefundPolicyDto>(policyPath(eventId, "refund-policy"), {
    method: "PUT",
    headers: JSON_HEADERS,
    body: JSON.stringify({
      type,
      tiers: type === "TIERED" ? tiers.map(({ minHoursBeforeSession, refundRateBp }) => ({ minHoursBeforeSession, refundRateBp })) : [],
    }),
  });
}
