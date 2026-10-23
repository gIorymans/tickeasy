import type { ApiResponse } from "@/lib/api/types";
import type { EventPolicyConfig } from "@/lib/organization/event-policy";
import { ORG_EVENT_POLICY_CONFIG } from "@/mocks/org-event-policy.mock";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";

/** Gateway configuration projection until the creator API exists; role-scoped fees never reach staff. */
export async function fetchEventPolicyConfig(canViewFinance: boolean, signal?: AbortSignal): Promise<ApiResponse<EventPolicyConfig>> {
  return withMockLatency(() => {
    // Local QA can exercise missing configuration and retry without changing saved form data.
    if (readMockCookie("tickeasy_mock_policy_config") === "error") throw new Error("EVENT_POLICY_CONFIG_UNAVAILABLE");
    const response = structuredClone(ORG_EVENT_POLICY_CONFIG);
    if (!canViewFinance) response.data.fees = null;
    return response;
  }, signal);
}
