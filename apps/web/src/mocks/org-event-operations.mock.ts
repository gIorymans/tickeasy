import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import { mockGetCurrentAccount } from "./session.mock";
import { readMockCookie } from "./mock-utils";
import { mockGetCurrentMembership, mockGetOrgEvent, mockMutateOrgEvent } from "./org-workspace.mock";

function failScenario(scenario: string) {
  if (readMockCookie("tickeasy_mock_event_operations") === scenario) throw new ApiError("CATALOG_OPERATION_UNAVAILABLE", "Operation temporarily unavailable", 503);
}

/** Pause preserves holds; resume is rejected while the organization is suspended. */
export function mockSetSalePaused(eventId: string, paused: boolean): void {
  const event = mockGetOrgEvent(eventId).data;
  const membership = mockGetCurrentMembership().data;
  if (!membership || !["ORG_MANAGER", "EVENT_MANAGER"].includes(membership.role_code)) throw new ApiError(API_ERROR_CODES.orgEventForbidden, "No sales permission", 403);
  if (!paused && membership.organization.status === "SUSPENDED") throw new ApiError("CATALOG_ORGANIZATION_SUSPENDED", "Organization suspended", 409);
  if (event.status !== "PUBLISHED" || event.is_sale_paused === paused) throw new ApiError("CATALOG_SALE_STATE_CHANGED", "Sales state changed", 409);
  failScenario("save-error");
  const actor = mockGetCurrentAccount().data;
  mockMutateOrgEvent(eventId, (current) => { current.is_sale_paused = paused; current.paused_at = paused ? new Date().toISOString() : null; current.paused_by_name = paused ? actor.display_name : null; });
}
