import { API_PATHS, IS_MOCK_API } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import type { ApiResponse } from "@/lib/api/types";
import { mockSetSalePaused } from "@/mocks/org-event-operations.mock";
import { withMockLatency } from "@/mocks/mock-utils";
import type { SalesPauseStateResponseDto } from "@/types/catalog";

/** Organizer pauses ticket sales of the event with a reason for the buyers (API 19). */
export async function pauseOrgEventSales(eventId: string, reason?: string): Promise<ApiResponse<SalesPauseStateResponseDto>> {
  return apiRequest<SalesPauseStateResponseDto>(API_PATHS.orgEventSalesPause(eventId), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason: reason?.trim() || "Tạm dừng bán vé theo yêu cầu của Ban Tổ Chức" }),
  });
}

/** Organizer lifts the sales pause of the event (API 20). */
export async function resumeOrgEventSales(eventId: string): Promise<ApiResponse<SalesPauseStateResponseDto>> {
  return apiRequest<SalesPauseStateResponseDto>(API_PATHS.orgEventSalesPause(eventId), { method: "DELETE" });
}

/** Rechecks the current sale state and authorization at confirmation time. */
export async function setOrgSalePaused(eventId: string, paused: boolean, reason?: string): Promise<ApiResponse<SalesPauseStateResponseDto | null>> {
  if (!IS_MOCK_API) return paused ? pauseOrgEventSales(eventId, reason) : resumeOrgEventSales(eventId);
  return withMockLatency(() => { mockSetSalePaused(eventId, paused); return { data: null, meta: {} }; });
}
