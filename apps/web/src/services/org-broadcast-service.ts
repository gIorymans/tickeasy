import { IS_MOCK_API } from "@/config/api";
import { ApiError } from "@/lib/api/api-error";
import { MOCK_BROADCAST_COOKIE, mockGetBroadcasts, mockCreateBroadcast, mockCancelBroadcast } from "@/mocks/org-broadcast.mock";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";
import type { BroadcastValues } from "@/types/org-broadcast";

function requireAdapter() {
  if (!IS_MOCK_API) throw new ApiError("NOTIFICATION_UNAVAILABLE", "Broadcast Gateway is not connected", 503);
}
/** Read the event-scoped history and recipient estimate; real Gateway contract is pending. */
export async function loadOrgBroadcasts(eventId: string, signal?: AbortSignal) {
  requireAdapter();
  return withMockLatency(() => mockGetBroadcasts(eventId), signal, readMockCookie(MOCK_BROADCAST_COOKIE) === "loading" ? 8_000 : 300);
}
/** Submit an authorized email or SMS broadcast using UTC scheduling. */
export async function createOrgBroadcast(eventId: string, values: BroadcastValues) {
  requireAdapter();
  return withMockLatency(() => mockCreateBroadcast(eventId, values), undefined, 600);
}
/** Cancel an unsent future broadcast with a fresh authorization/state check. */
export async function cancelOrgBroadcast(eventId: string, id: string) {
  requireAdapter();
  return withMockLatency(() => mockCancelBroadcast(eventId, id), undefined, 500);
}
