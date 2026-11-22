import { isMockApiDomain } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import type { ApiResponse, SpringPageDto } from "@/lib/api/types";
import { MOCK_BROADCAST_COOKIE, mockGetBroadcasts, mockCreateBroadcast, mockCancelBroadcast } from "@/mocks/org-broadcast.mock";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";
import type { ApiBroadcast, ApiBroadcastAudience, BroadcastChannel, BroadcastValues, OrgBroadcastData, OrgBroadcastDto } from "@/types/org-broadcast";

const BROADCAST_HISTORY_SIZE = 100;
const CHANNELS: readonly BroadcastChannel[] = ["EMAIL", "SMS"];

function basePath(eventId: string) {
  return `/api/v1/organizations/current/events/${encodeURIComponent(eventId)}/broadcasts`;
}

function toBroadcast(item: ApiBroadcast): OrgBroadcastDto {
  return {
    id: item.id,
    org_id: item.orgId,
    event_id: item.eventId,
    created_by: item.createdBy,
    session_id: item.sessionId,
    channel: item.channel,
    title: item.title,
    subject: item.subject,
    content: item.content,
    status: item.status,
    recipient_count: item.recipientCount,
    sent_count: item.sentCount,
    failed_count: item.failedCount,
    scheduled_at: item.scheduledAt,
    started_at: item.startedAt,
    completed_at: item.completedAt,
    created_at: item.createdAt,
  };
}

/**
 * Reads the newest broadcasts of the event and the audience of each channel in parallel.
 * @throws ApiError 403 for a role without access, or any gateway failure
 */
export async function loadOrgBroadcasts(eventId: string, signal?: AbortSignal): Promise<ApiResponse<OrgBroadcastData>> {
  if (isMockApiDomain("broadcasts")) {
    return withMockLatency(() => mockGetBroadcasts(eventId), signal, readMockCookie(MOCK_BROADCAST_COOKIE) === "loading" ? 8_000 : 300);
  }
  const path = basePath(eventId);
  const [list, ...audiences] = await Promise.all([
    apiRequest<SpringPageDto<ApiBroadcast>>(`${path}?page=0&size=${BROADCAST_HISTORY_SIZE}`, { signal }),
    ...CHANNELS.map((channel) => apiRequest<ApiBroadcastAudience>(`${path}/audience?channel=${channel}`, { signal })),
  ]);
  return {
    data: {
      campaigns: list.data.content.map(toBroadcast),
      recipients: audiences.flatMap(({ data }) => data.recipients.map((row) => ({ session_id: row.sessionId, channel: data.channel, count: row.count }))),
    },
    meta: {},
  };
}

/**
 * Creates a broadcast; without `scheduled_at` it starts sending at once.
 * @throws ApiError 422 `NOTIFICATION_BROADCAST_NO_RECIPIENTS`, 400 field codes, 403, or gateway failure
 */
export async function createOrgBroadcast(eventId: string, values: BroadcastValues) {
  if (isMockApiDomain("broadcasts")) return withMockLatency(() => mockCreateBroadcast(eventId, values), undefined, 600);
  const response = await apiRequest<ApiBroadcast>(basePath(eventId), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sessionId: values.session_id,
      channel: values.channel,
      title: values.title.trim(),
      content: values.content,
      scheduledAt: values.scheduled_at,
    }),
  });
  return { data: toBroadcast(response.data), meta: {} };
}

/**
 * Cancels a broadcast that has not started.
 * @throws ApiError 404 `NOTIFICATION_BROADCAST_NOT_FOUND`, 409 `NOTIFICATION_BROADCAST_ALREADY_STARTED`
 */
export async function cancelOrgBroadcast(eventId: string, id: string) {
  if (isMockApiDomain("broadcasts")) return withMockLatency(() => mockCancelBroadcast(eventId, id), undefined, 500);
  await apiRequest<ApiBroadcast>(`${basePath(eventId)}/${encodeURIComponent(id)}`, { method: "DELETE" });
  return { data: null, meta: {} };
}
