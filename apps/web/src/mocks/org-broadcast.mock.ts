import { ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import { broadcastIssues } from "@/lib/organization/broadcast";
import type { BroadcastValues, OrgBroadcastData, OrgBroadcastDto } from "@/types/org-broadcast";
import { readMockCookie } from "./mock-utils";
import { mockGetOrgEvent, mockGetCurrentMembership } from "./org-workspace.mock";
import { mockGetCurrentAccount } from "./session.mock";

/** Scenarios: empty, loading, error, send-error, cancel-error, no-recipients. */
export const MOCK_BROADCAST_COOKIE = "tickeasy_mock_broadcast";
const STORAGE_KEY = "tickeasy.org-broadcast.v1";

function stored(): Record<string, OrgBroadcastDto[]> {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, OrgBroadcastDto[]>; }
  catch { throw new ApiError("NOTIFICATION_STORAGE_UNAVAILABLE", "Cannot read broadcast history", 503); }
}
function persist(eventId: string, campaigns: OrgBroadcastDto[]) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...stored(), [eventId]: campaigns })); }
  catch { throw new ApiError("NOTIFICATION_STORAGE_UNAVAILABLE", "Cannot save broadcast history", 503); }
}
function currentMembership() {
  const membership = mockGetCurrentMembership().data;
  if (!membership) throw new ApiError("NOTIFICATION_FORBIDDEN", "Organization membership required", 403);
  return membership;
}

/** Event authorization is rechecked for every read and mutation, including role changes. */
export function mockGetBroadcasts(eventId: string): ApiResponse<OrgBroadcastData> {
  const event = mockGetOrgEvent(eventId).data;
  const membership = currentMembership();
  const creatorId = mockGetCurrentAccount().data.id;
  const scenario = readMockCookie(MOCK_BROADCAST_COOKIE);
  if (scenario === "error") throw new ApiError("NOTIFICATION_UNAVAILABLE", "Cannot load broadcast history", 503);
  const noRecipients = scenario === "no-recipients" || ["DRAFT", "REJECTED", "PENDING_APPROVAL", "APPROVED"].includes(event.status);
  // Counts are a recipient projection, not ticket inventory: one holder may have several tickets.
  const recipients: Omit<OrgBroadcastData["recipients"][number], "channel">[] = event.sessions.map((session, index) => ({ session_id: session.id, count: noRecipients ? 0 : Math.max(0, 604 - index * 27) }));
  recipients.unshift({ session_id: null, count: noRecipients ? 0 : recipients.reduce((sum, row) => sum + row.count, 0) - Math.max(0, recipients.length - 1) * 42 });
  const base: OrgBroadcastDto = { id: "broadcast-gate", org_id: membership.organization.id, event_id: eventId, created_by: creatorId, session_id: null, channel: "EMAIL", title: "Hướng dẫn vào cổng và nhận chỗ ngồi", subject: "Hướng dẫn vào cổng và nhận chỗ ngồi", content: "Cổng đón khách mở trước giờ diễn 60 phút. Vui lòng chuẩn bị mã QR trong mục Vé của tôi.", status: "COMPLETED", recipient_count: recipients[0].count, sent_count: Math.max(0, recipients[0].count - 3), failed_count: noRecipients ? 0 : 3, scheduled_at: null, started_at: new Date(Date.now() - 86_400_000).toISOString(), completed_at: new Date(Date.now() - 86_340_000).toISOString(), created_at: new Date(Date.now() - 86_500_000).toISOString() };
  const campaigns = stored()[eventId] ?? (scenario === "empty" || noRecipients ? [] : [
    { ...base, id: "broadcast-reminder", title: "Nhắc lịch và hướng dẫn chuẩn bị vé", subject: "Nhắc lịch và hướng dẫn chuẩn bị vé", status: "SCHEDULED", session_id: event.sessions[0]?.id ?? null, recipient_count: recipients[1]?.count ?? 0, sent_count: 0, failed_count: 0, started_at: null, completed_at: null, scheduled_at: new Date(Date.now() + 86_400_000).toISOString() },
    base,
    { ...base, id: "broadcast-sms", channel: "SMS", title: "Thông tin điểm đón khách", subject: null, status: "FAILED", sent_count: 0, failed_count: base.recipient_count },
  ]);
  return { data: { campaigns, recipients: (["EMAIL", "SMS"] as const).flatMap((channel) => recipients.map((row) => ({ ...row, channel }))) }, meta: {} };
}

/** Persist one channel only; an immediate submission stays PROCESSING until provider results exist. */
export function mockCreateBroadcast(eventId: string, values: BroadcastValues): ApiResponse<OrgBroadcastDto> {
  const event = mockGetOrgEvent(eventId).data;
  const membership = currentMembership();
  const data = mockGetBroadcasts(eventId).data;
  if (readMockCookie(MOCK_BROADCAST_COOKIE) === "send-error") throw new ApiError("NOTIFICATION_SEND_FAILED", "Cannot create broadcast", 503);
  const count = data.recipients.find((row) => row.session_id === values.session_id && row.channel === values.channel)?.count ?? 0;
  if (!count || Object.values(broadcastIssues(values, values.scheduled_at !== null, event.sessions.map((session) => session.id))).some(Boolean)) throw new ApiError("NOTIFICATION_INVALID", "Check broadcast fields and recipients", 422);
  const campaign: OrgBroadcastDto = { ...values, title: values.title.trim(), content: values.content, id: crypto.randomUUID(), org_id: membership.organization.id, event_id: eventId, created_by: mockGetCurrentAccount().data.id, subject: values.channel === "EMAIL" ? values.title.trim() : null, status: values.scheduled_at ? "SCHEDULED" : "PROCESSING", recipient_count: count, sent_count: 0, failed_count: 0, started_at: values.scheduled_at ? null : new Date().toISOString(), completed_at: null, created_at: new Date().toISOString() };
  persist(eventId, [campaign, ...data.campaigns]);
  return { data: campaign, meta: {} };
}

/** Cancel only a future scheduled message; processing/completed messages cannot be recalled. */
export function mockCancelBroadcast(eventId: string, id: string): ApiResponse<null> {
  const data = mockGetBroadcasts(eventId).data;
  if (readMockCookie(MOCK_BROADCAST_COOKIE) === "cancel-error") throw new ApiError("NOTIFICATION_CANCEL_FAILED", "Cannot cancel broadcast", 503);
  const campaign = data.campaigns.find((item) => item.id === id);
  if (!campaign || campaign.status !== "SCHEDULED" || !campaign.scheduled_at || Date.parse(campaign.scheduled_at) <= Date.now()) throw new ApiError("NOTIFICATION_ALREADY_STARTED", "Broadcast can no longer be cancelled", 409);
  persist(eventId, data.campaigns.map((item) => item.id === id ? { ...item, status: "CANCELLED" } : item));
  return { data: null, meta: {} };
}
