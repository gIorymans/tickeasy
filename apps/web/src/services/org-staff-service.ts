import { IS_MOCK_API } from "@/config/api";
import { IDENTITY_API_PATHS, IS_IDENTITY_MOCK } from "@/config/identity";
import { ApiError } from "@/lib/api/api-error";
import { identityDataRequest } from "@/lib/identity/client";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";
import { MOCK_STAFF_COOKIE, mockGetStaff, mockStaffCommand, mockGetInvitation, mockRespondInvitation } from "@/mocks/org-staff.mock";
import type { StaffCommand } from "@/types/org-staff";

function requireAdapter() {
  if (!IS_MOCK_API) throw new ApiError("STAFF_UNAVAILABLE", "Staff Gateway contract is not connected", 503);
}

/** Load the typed staff projection; real calls must go through Gateway once contracted. */
export async function loadOrgStaff(eventId?: string, signal?: AbortSignal) {
  requireAdapter();
  return withMockLatency(() => mockGetStaff(eventId), signal, readMockCookie(MOCK_STAFF_COOKIE) === "loading" ? 8000 : 300);
}

/** Submit one authorized staff action; the mock never sends real email. */
export async function submitStaffCommand(command: StaffCommand) {
  if (command.type === "leave" && !IS_IDENTITY_MOCK) {
    return identityDataRequest<{ left: boolean }>(IDENTITY_API_PATHS.currentMembership, {
      method: "DELETE",
    });
  }
  requireAdapter();
  return withMockLatency(() => mockStaffCommand(command), undefined, 500);
}

/** Read a token-addressed invitation without requiring membership in the target organization. */
export async function loadInvitation(id: string, signal?: AbortSignal) {
  requireAdapter();
  return withMockLatency(() => mockGetInvitation(id), signal);
}

/** Respond as the current account, verifying its email and organization eligibility again. */
export async function respondInvitation(id: string, accept: boolean) {
  requireAdapter();
  return withMockLatency(() => mockRespondInvitation(id, accept), undefined, 500);
}
