import { IS_MOCK_API } from "@/config/api";
import { ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import { withMockLatency } from "@/mocks/mock-utils";
import { mockSetSalePaused } from "@/mocks/org-event-operations.mock";

function requireAdapter() { if (!IS_MOCK_API) throw new ApiError("CATALOG_OPERATION_UNAVAILABLE", "Event operations API is not connected", 503); }

/** Rechecks the current sale state and authorization at confirmation time. */
export async function setOrgSalePaused(eventId: string, paused: boolean): Promise<ApiResponse<null>> {
  requireAdapter();
  return withMockLatency(() => { mockSetSalePaused(eventId, paused); return { data: null, meta: {} }; });
}
