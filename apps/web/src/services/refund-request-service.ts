import { API_PATHS, isMockApiDomain } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import { withMockLatency } from "@/mocks/mock-utils";
import { mockCreateRefundRequest, mockGetRefundRequest, mockListRefundRequests, mockRefundImpact } from "@/mocks/org-refund-requests.mock";
import type {
  CreateRefundRequestInput,
  RefundImpactDto,
  RefundImpactView,
  RefundRequestDto,
  RefundRequestPageDto,
  RefundRequestStatus,
} from "@/types/refund-requests";

const JSON_HEADERS = { "Content-Type": "application/json" };

/** Refund requests share their event ids with the organizer event pages, so they follow that domain. */
const IS_ORG_MOCKED = () => isMockApiDomain("org-events");

function eventPath(eventId: string, suffix: string) {
  return `${API_PATHS.orgEvents}/${encodeURIComponent(eventId)}/${suffix}`;
}

/**
 * Whole-event estimate (`GET .../refund-impact`). The event is always read in full, so the dialog
 * knows which session would be left last and can explain the new settlement date.
 */
export async function fetchRefundImpact(eventId: string, signal?: AbortSignal): Promise<RefundImpactDto> {
  if (IS_ORG_MOCKED()) return withMockLatency(() => mockRefundImpact(eventId), signal);
  return (await apiRequest<RefundImpactDto>(eventPath(eventId, "refund-impact"), { signal })).data;
}

/** Reduces the whole-event estimate to one session, or keeps the totals for the whole event. */
export function toRefundImpactView(impact: RefundImpactDto, sessionId: string | null): RefundImpactView {
  const scope = sessionId ? impact.sessions.filter((session) => session.sessionId === sessionId) : impact.sessions;
  const sum = (pick: (row: (typeof scope)[number]) => number) => scope.reduce((total, row) => total + pick(row), 0);
  const scheduled = impact.sessions
    .filter((session) => session.status === "SCHEDULED" && session.startsAt)
    .toSorted((a, b) => Date.parse(a.startsAt ?? "") - Date.parse(b.startsAt ?? ""));
  const inScope = new Set(scope.map((session) => session.sessionId));
  const remaining = impact.sessions.filter((session) => session.status !== "CANCELLED" && !inScope.has(session.sessionId) && session.endsAt);
  const settlementEndsAt = remaining.reduce<string | null>((latest, session) => !latest || Date.parse(session.endsAt ?? "") > Date.parse(latest) ? session.endsAt : latest, null);
  return {
    affectedTickets: sum((row) => row.ticketCount),
    refundAmount: sum((row) => row.refundAmount),
    alreadyRefundedAmount: sum((row) => row.alreadyRefundedAmount),
    waivedPlatformFeeAmount: sum((row) => row.waivedPlatformFeeAmount),
    estimatedDebtAmount: sum((row) => row.estimatedOrganizerDebtAmount),
    changesSettlementDate: sessionId !== null && scheduled.at(-1)?.sessionId === sessionId,
    settlementEndsAt,
    claimedByRefundRequestId: scope.find((session) => session.claimedByRefundRequestId)?.claimedByRefundRequestId ?? null,
    refundAllowed: impact.settlement ? impact.settlement.refundAllowed : null,
  };
}

/** Submits the request; it waits in PENDING_APPROVAL until an admin decides. Never retried. */
export async function createRefundRequest(eventId: string, input: CreateRefundRequestInput): Promise<RefundRequestDto> {
  if (IS_ORG_MOCKED()) return withMockLatency(() => mockCreateRefundRequest(eventId, input));
  return (await apiRequest<RefundRequestDto>(eventPath(eventId, "refund-requests"), { method: "POST", headers: JSON_HEADERS, body: JSON.stringify(input) })).data;
}

/** Requests of one event, newest first; one page is enough for an event. */
export async function listRefundRequests(eventId: string, signal?: AbortSignal): Promise<RefundRequestPageDto> {
  if (IS_ORG_MOCKED()) return withMockLatency(() => mockListRefundRequests(eventId), signal);
  return (await apiRequest<RefundRequestPageDto>(`${eventPath(eventId, "refund-requests")}?page=0&size=100`, { signal })).data;
}

export async function getRefundRequest(eventId: string, refundRequestId: string, signal?: AbortSignal): Promise<RefundRequestDto> {
  if (IS_ORG_MOCKED()) return withMockLatency(() => mockGetRefundRequest(eventId, refundRequestId), signal);
  return (await apiRequest<RefundRequestDto>(eventPath(eventId, `refund-requests/${encodeURIComponent(refundRequestId)}`), { signal })).data;
}

/** Admin queue filters; the gateway pages from 0 while admin screens count pages from 1. */
export interface AdminRefundRequestQuery {
  status: RefundRequestStatus;
  page: number;
  pageSize: number;
}

export async function listAdminRefundRequests(query: AdminRefundRequestQuery, signal?: AbortSignal): Promise<RefundRequestPageDto> {
  const params = new URLSearchParams({ status: query.status, page: String(query.page - 1), size: String(query.pageSize) });
  return (await apiRequest<RefundRequestPageDto>(`${API_PATHS.adminRefundRequests}?${params}`, { signal })).data;
}

export async function getAdminRefundRequest(refundRequestId: string, signal?: AbortSignal): Promise<RefundRequestDto> {
  return (await apiRequest<RefundRequestDto>(`${API_PATHS.adminRefundRequests}/${encodeURIComponent(refundRequestId)}`, { signal })).data;
}

/** Starts the refund saga; a request already decided answers 409. */
export async function approveRefundRequest(refundRequestId: string, note: string): Promise<RefundRequestDto> {
  const body = note.trim() ? JSON.stringify({ note: note.trim() }) : undefined;
  return (await apiRequest<RefundRequestDto>(`${API_PATHS.adminRefundRequests}/${encodeURIComponent(refundRequestId)}/approve`, { method: "POST", headers: JSON_HEADERS, body })).data;
}

export async function rejectRefundRequest(refundRequestId: string, reason: string): Promise<RefundRequestDto> {
  return (await apiRequest<RefundRequestDto>(`${API_PATHS.adminRefundRequests}/${encodeURIComponent(refundRequestId)}/rejections`, { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ reason: reason.trim() }) })).data;
}
