import { API_PATHS, IS_MOCK_API } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";
import { MOCK_SETTLEMENTS_COOKIE, mockGetOrgSettlement, mockGetOrgSettlements } from "@/mocks/org-settlements.mock";
import type { OrgSettlementDto } from "@/types/org-settlements";

export type SettlementReference = { settlementId: string } | { eventId: string };

const mockDelay = () => readMockCookie(MOCK_SETTLEMENTS_COOKIE) === "loading" ? 8_000 : 300;

/** Reads through the Gateway; the REST projection awaits a backend contract. */
export async function fetchOrgSettlements(signal?: AbortSignal): Promise<OrgSettlementDto[]> {
  const response = IS_MOCK_API
    ? await withMockLatency(mockGetOrgSettlements, signal, mockDelay())
    : await apiRequest<OrgSettlementDto[]>(API_PATHS.orgSettlements, { signal });
  return response.data;
}

/** Loads the same statement from either its period route or its event tab. */
export async function fetchOrgSettlement(reference: SettlementReference, signal?: AbortSignal): Promise<OrgSettlementDto> {
  const path = "settlementId" in reference
    ? `${API_PATHS.orgSettlements}/${encodeURIComponent(reference.settlementId)}`
    : `${API_PATHS.orgEvents}/${encodeURIComponent(reference.eventId)}/settlement`;
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetOrgSettlement(reference), signal, mockDelay())
    : await apiRequest<OrgSettlementDto>(path, { signal });
  return response.data;
}
