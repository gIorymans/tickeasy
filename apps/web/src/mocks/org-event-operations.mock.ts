import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type { OrgCancellationChallengeDto, OrgCancellationImpactDto, OrgCancellationRefundDto } from "@/types/org-event-operations";
import { mockGetCurrentAccount } from "./session.mock";
import { readMockCookie } from "./mock-utils";
import { mockGetOrgEventOverview } from "./org-event-overview.mock";
import { readReviewRecords } from "./org-event-review.mock";
import { mockGetCurrentMembership, mockGetOrgEvent, mockMutateOrgEvent } from "./org-workspace.mock";

const REFUNDS_KEY = "tickeasy-org-cancellation-refunds-v1";
const CHALLENGES_KEY = "tickeasy-org-cancellation-challenges-v1";
const RESEND_SECONDS = 60;
const VALID_SECONDS = 300;
const MOCK_GATEWAY_COMBINED_FEE_BP = 240;
interface Challenge { eventId: string; sessionId: string | null; announcement: string; expiresAt: number; resendAt: number; attempts: number }

function readRefunds(): Record<string, OrgCancellationRefundDto[]> {
  return JSON.parse(localStorage.getItem(REFUNDS_KEY) ?? "{}") as Record<string, OrgCancellationRefundDto[]>;
}
function readChallenges(): Record<string, Challenge> {
  return JSON.parse(sessionStorage.getItem(CHALLENGES_KEY) ?? "{}") as Record<string, Challenge>;
}
function failScenario(scenario: string) {
  if (readMockCookie("tickeasy_mock_event_operations") === scenario) throw new ApiError("CATALOG_OPERATION_UNAVAILABLE", "Operation temporarily unavailable", 503);
}
function requireCancellation(eventId: string, sessionId: string | null) {
  const event = mockGetOrgEvent(eventId).data;
  if (mockGetCurrentMembership().data?.role_code !== "ORG_MANAGER") throw new ApiError(API_ERROR_CODES.orgEventForbidden, "Cancellation requires an organization manager", 403);
  if (!["APPROVED", "PUBLISHED"].includes(event.status)) throw new ApiError("CATALOG_EVENT_NOT_CANCELLABLE", "Event cannot be cancelled", 409);
  if (sessionId && !event.sessions.some((session) => session.id === sessionId && session.status === "SCHEDULED")) throw new ApiError("CATALOG_SESSION_NOT_CANCELLABLE", "Session cannot be cancelled", 409);
  if (!event.sessions.some((session) => session.status === "SCHEDULED")) throw new ApiError("CATALOG_EVENT_NOT_CANCELLABLE", "No active sessions", 409);
  return event;
}

/** Mock scenarios: impact-error, send-error, save-error, refund-error; OTP 123456 succeeds, 000000 expires. */
export function mockCancellationImpact(eventId: string, sessionId: string | null): OrgCancellationImpactDto {
  const event = requireCancellation(eventId, sessionId);
  failScenario("impact-error");
  const report = mockGetOrgEventOverview(eventId).data;
  const scope = event.sessions.filter((session) => session.status !== "CANCELLED" && (sessionId === null || session.id === sessionId));
  const rows = report.inventory.filter((row) => scope.some((session) => session.id === row.session_id));
  // The fixture has no discounts and its prior refunded tickets are fully refunded.
  // A real gateway supplies remaining payable snapshots, never a client-side price calculation.
  const totals = rows.reduce((total, row) => {
    const remaining = row.tickets_sold - row.tickets_refunded;
    const price = report.ticket_classes.find((ticket) => ticket.id === row.ticket_class_id)?.price ?? 0;
    return { tickets: total.tickets + remaining, amount: total.amount + remaining * price };
  }, { tickets: 0, amount: 0 });
  const active = event.sessions.filter((session) => session.status !== "CANCELLED").toSorted((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const changesDate = sessionId !== null && active.at(-1)?.id === sessionId;
  const last = active.filter((session) => !scope.some((item) => item.id === session.id)).at(-1);
  const approved = readReviewRecords()[eventId]?.values;
  const endsAt = last ? approved?.sessions.find((session) => session.id === last.id)?.endsAt ?? new Date(Date.parse(last.starts_at) + 2 * 3600_000).toISOString() : null;
  return { event_id: eventId, session_id: sessionId, affected_tickets: totals.tickets, refund_amount: totals.amount, estimated_gateway_fee_amount: Math.round(totals.amount * MOCK_GATEWAY_COMBINED_FEE_BP / 10_000), currency: "VND", settlement_ends_at: endsAt, changes_settlement_date: changesDate };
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

/** Issue a scoped email challenge; resending is rate limited even across dialog remounts. */
export function mockSendCancellationCode(eventId: string, sessionId: string | null, announcement: string): OrgCancellationChallengeDto {
  requireCancellation(eventId, sessionId);
  if (!announcement.trim() || announcement.length > 2000) throw new ApiError("CATALOG_ANNOUNCEMENT_REQUIRED", "Announcement required", 422);
  failScenario("send-error");
  const challenges = readChallenges();
  const previous = Object.values(challenges).find((challenge) => challenge.eventId === eventId && challenge.sessionId === sessionId && challenge.announcement === announcement.trim() && challenge.resendAt > Date.now());
  if (previous) throw new ApiError("IDENTITY_OTP_RESEND_LIMIT", "Wait before requesting another code", 429);
  const id = crypto.randomUUID();
  challenges[id] = { eventId, sessionId, announcement: announcement.trim(), expiresAt: Date.now() + VALID_SECONDS * 1000, resendAt: Date.now() + RESEND_SECONDS * 1000, attempts: 5 };
  sessionStorage.setItem(CHALLENGES_KEY, JSON.stringify(challenges));
  const [local, domain] = mockGetCurrentAccount().data.email.split("@");
  return { id, masked_destination: `${local.slice(0, 2)}***@${domain}`, resend_after_seconds: RESEND_SECONDS };
}

/** Atomically stores the cancelled lifecycle and refund batch before consuming the challenge. */
export function mockCancelOrgEvent(eventId: string, sessionId: string | null, announcement: string, challengeId: string, code: string): void {
  const event = requireCancellation(eventId, sessionId);
  const challenges = readChallenges();
  const challenge = challenges[challengeId];
  if (!challenge || challenge.expiresAt < Date.now() || code === "000000") throw new ApiError(API_ERROR_CODES.otpExpired, "Code expired", 410);
  if (challenge.attempts <= 0) throw new ApiError(API_ERROR_CODES.otpAttemptsExceeded, "Too many attempts", 429);
  if (challenge.eventId !== eventId || challenge.sessionId !== sessionId || challenge.announcement !== announcement.trim()) throw new ApiError(API_ERROR_CODES.otpInvalid, "Challenge scope changed", 422);
  if (code !== "123456") { challenge.attempts -= 1; sessionStorage.setItem(CHALLENGES_KEY, JSON.stringify(challenges)); throw new ApiError(challenge.attempts ? API_ERROR_CODES.otpInvalid : API_ERROR_CODES.otpAttemptsExceeded, "Invalid code", 422); }
  failScenario("save-error");
  const impact = mockCancellationImpact(eventId, sessionId);
  const sessionIds = event.sessions.filter((session) => session.status !== "CANCELLED" && (sessionId === null || session.id === sessionId)).map((session) => session.id);
  const refunds = readRefunds();
  const batch: OrgCancellationRefundDto = { id: crypto.randomUUID(), session_id: sessionId, session_ids: sessionIds, announcement_text: announcement.trim(), created_at: new Date().toISOString(), status: impact.affected_tickets ? "PREPARING" : "COMPLETED", total_items: 0, succeeded_items: 0, failed_items: 0, total_additional_refund_amount: impact.refund_amount, refunded_amount: 0, currency: "VND" };
  const previous = localStorage.getItem(REFUNDS_KEY);
  localStorage.setItem(REFUNDS_KEY, JSON.stringify({ ...refunds, [eventId]: [...(refunds[eventId] ?? []), batch] }));
  try {
    mockMutateOrgEvent(eventId, (current) => {
      current.sessions = current.sessions.map((session) => sessionIds.includes(session.id) ? { ...session, status: "CANCELLED" } : session);
      if (sessionId === null || current.sessions.every((session) => session.status === "CANCELLED")) { current.status = "CANCELLED"; current.is_sale_paused = false; current.paused_at = null; current.paused_by_name = null; current.change_request = null; }
    });
  } catch (error) {
    if (previous === null) localStorage.removeItem(REFUNDS_KEY); else localStorage.setItem(REFUNDS_KEY, previous);
    throw error;
  }
  delete challenges[challengeId];
  sessionStorage.setItem(CHALLENGES_KEY, JSON.stringify(challenges));
}

/** Progress stays pending until the mock backend supplies a result; no fabricated timer completes refunds. */
export function mockCancellationRefunds(eventId: string): OrgCancellationRefundDto[] {
  mockGetOrgEvent(eventId);
  if (mockGetCurrentMembership().data?.role_code !== "ORG_MANAGER") throw new ApiError(API_ERROR_CODES.orgEventForbidden, "Finance access required", 403);
  failScenario("refund-error");
  return readRefunds()[eventId] ?? [];
}
