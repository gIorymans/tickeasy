import { IS_MOCK_API } from "@/config/api";
import { ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import { withMockLatency } from "@/mocks/mock-utils";
import { mockCancellationImpact, mockCancellationRefunds, mockCancelOrgEvent, mockSendCancellationCode, mockSetSalePaused } from "@/mocks/org-event-operations.mock";
import type { OrgCancellationChallengeDto, OrgCancellationImpactDto, OrgCancellationRefundDto } from "@/types/org-event-operations";

function requireAdapter() { if (!IS_MOCK_API) throw new ApiError("CATALOG_OPERATION_UNAVAILABLE", "Event operations API is not connected", 503); }

/** Load the authoritative impact before offering cancellation. */
export async function fetchCancellationImpact(eventId: string, sessionId: string | null): Promise<ApiResponse<OrgCancellationImpactDto>> {
  requireAdapter();
  return withMockLatency(() => ({ data: mockCancellationImpact(eventId, sessionId), meta: {} }));
}
/** Rechecks the current sale state and authorization at confirmation time. */
export async function setOrgSalePaused(eventId: string, paused: boolean): Promise<ApiResponse<null>> {
  requireAdapter();
  return withMockLatency(() => { mockSetSalePaused(eventId, paused); return { data: null, meta: {} }; });
}
/** Request an email code for a particular cancellation and announcement. */
export async function sendOrgCancellationCode(eventId: string, sessionId: string | null, announcement: string): Promise<ApiResponse<OrgCancellationChallengeDto>> {
  requireAdapter();
  return withMockLatency(() => ({ data: mockSendCancellationCode(eventId, sessionId, announcement), meta: {} }));
}
/** Cancel the selected scope; failed mutations keep the announcement and code intact. */
export async function cancelOrgEvent(eventId: string, sessionId: string | null, announcement: string, challengeId: string, code: string): Promise<ApiResponse<null>> {
  requireAdapter();
  return withMockLatency(() => { mockCancelOrgEvent(eventId, sessionId, announcement, challengeId, code); return { data: null, meta: {} }; });
}
/** Read refund batches without exposing buyer contacts. */
export async function fetchOrgCancellationRefunds(eventId: string): Promise<ApiResponse<OrgCancellationRefundDto[]>> {
  requireAdapter();
  return withMockLatency(() => ({ data: mockCancellationRefunds(eventId), meta: {} }));
}
