import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type {
  CreateRefundRequestInput,
  RefundImpactDto,
  RefundImpactSessionDto,
  RefundRequestDto,
  RefundRequestPageDto,
} from "@/types/refund-requests";
import { UNFINISHED_REFUND_STATUSES } from "@/types/refund-requests";
import { readMockCookie } from "./mock-utils";
import { mockGetCurrentAccount } from "./session.mock";
import { mockGetOrgEventOverview } from "./org-event-overview.mock";
import { readReviewRecords } from "./org-event-review.mock";
import { mockGetCurrentMembership, mockGetOrgEvent, mockMutateOrgEvent } from "./org-workspace.mock";

const REQUESTS_KEY = "tickeasy-org-refund-requests-v1";
const GATEWAY_PAYMENT_FEE_BP = 200;
const GATEWAY_REFUND_FEE_BP = 200;
const PLATFORM_FEE_BP = 500;
const DEFAULT_SESSION_HOURS = 2;

function readRequests(): Record<string, RefundRequestDto[]> {
  return JSON.parse(localStorage.getItem(REQUESTS_KEY) ?? "{}") as Record<string, RefundRequestDto[]>;
}

function writeRequests(requests: Record<string, RefundRequestDto[]>) {
  localStorage.setItem(REQUESTS_KEY, JSON.stringify(requests));
}

/** Cookie `tickeasy_mock_refund_requests` = impact-error | save-error | paid-out simulates failures. */
function failScenario(scenario: string) {
  if (readMockCookie("tickeasy_mock_refund_requests") !== scenario) return;
  if (scenario === "paid-out") throw new ApiError("CATALOG_REFUND_REQUEST_SETTLEMENT_PAID_OUT", "Settlement has a payout", 409);
  throw new ApiError("CATALOG_ANALYTICS_UNAVAILABLE", "Settlement status cannot be verified", 503);
}

function rate(amount: number, bp: number) {
  return Math.round((amount * bp) / 10_000);
}

/** Session figures come from the overview fixture; prior refunded tickets count as fully refunded. */
export function mockRefundImpact(eventId: string): RefundImpactDto {
  const event = mockGetOrgEvent(eventId).data;
  failScenario("impact-error");
  const report = mockGetOrgEventOverview(eventId).data;
  const approved = readReviewRecords()[eventId]?.values;
  const claimed = new Map<string, string>();
  for (const request of readRequests()[eventId] ?? []) {
    if (UNFINISHED_REFUND_STATUSES.includes(request.status)) request.sessions.forEach((session) => claimed.set(session.sessionId, request.refundRequestId));
  }
  const sessions: RefundImpactSessionDto[] = event.sessions.map((session, index) => {
    const rows = report.inventory.filter((row) => row.session_id === session.id);
    const tickets = rows.reduce((total, row) => total + row.tickets_sold, 0);
    const refunded = rows.reduce((total, row) => total + row.tickets_refunded, 0);
    const price = (ticketClassId: string) => report.ticket_classes.find((ticket) => ticket.id === ticketClassId)?.price ?? 0;
    const paid = rows.reduce((total, row) => total + row.tickets_sold * price(row.ticket_class_id), 0);
    const alreadyRefunded = rows.reduce((total, row) => total + row.tickets_refunded * price(row.ticket_class_id), 0);
    const refundAmount = paid - alreadyRefunded;
    const paymentFee = rate(paid, GATEWAY_PAYMENT_FEE_BP);
    const refundFee = rate(refundAmount, GATEWAY_REFUND_FEE_BP);
    const endsAt = approved?.sessions.find((item) => item.id === session.id)?.endsAt
      ?? new Date(Date.parse(session.starts_at) + DEFAULT_SESSION_HOURS * 3600_000).toISOString();
    return {
      sessionId: session.id, sessionNo: index + 1, startsAt: session.starts_at, endsAt, status: session.status,
      claimedByRefundRequestId: claimed.get(session.id) ?? null,
      orderCount: tickets, ticketCount: tickets - refunded, paidAmount: paid, alreadyRefundedAmount: alreadyRefunded, refundAmount,
      waivedPlatformFeeAmount: rate(refundAmount, PLATFORM_FEE_BP),
      estimatedGatewayPaymentFeeAmount: paymentFee, estimatedGatewayRefundFeeAmount: refundFee, estimatedOrganizerDebtAmount: paymentFee + refundFee,
    };
  });
  const total = (pick: (row: RefundImpactSessionDto) => number) => sessions.reduce((sum, row) => sum + pick(row), 0);
  return {
    eventId, currency: "VND",
    feeRates: { gatewayPaymentFeeRateBp: GATEWAY_PAYMENT_FEE_BP, gatewayRefundFeeRateBp: GATEWAY_REFUND_FEE_BP, financeConfigVersion: "mock" },
    sessions,
    totals: {
      sessionCount: sessions.length, orderCount: total((row) => row.orderCount), ticketCount: total((row) => row.ticketCount),
      paidAmount: total((row) => row.paidAmount), alreadyRefundedAmount: total((row) => row.alreadyRefundedAmount), refundAmount: total((row) => row.refundAmount),
      waivedPlatformFeeAmount: total((row) => row.waivedPlatformFeeAmount), estimatedGatewayPaymentFeeAmount: total((row) => row.estimatedGatewayPaymentFeeAmount),
      estimatedGatewayRefundFeeAmount: total((row) => row.estimatedGatewayRefundFeeAmount), estimatedOrganizerDebtAmount: total((row) => row.estimatedOrganizerDebtAmount),
    },
    settlement: { settlementExists: false, settlementId: null, settlementStatus: null, paidAmount: 0, refundAllowed: true },
  };
}

/** Mirrors Catalog: manager only, claims every session of the scope and pauses sessions still on sale. */
export function mockCreateRefundRequest(eventId: string, input: CreateRefundRequestInput): RefundRequestDto {
  const event = mockGetOrgEvent(eventId).data;
  if (mockGetCurrentMembership().data?.role_code !== "ORG_MANAGER") throw new ApiError(API_ERROR_CODES.orgEventForbidden, "Refund requests require an organization manager", 403);
  if (!["APPROVED", "PUBLISHED", "COMPLETED"].includes(event.status)) throw new ApiError("CATALOG_REFUND_REQUEST_EVENT_NOT_ELIGIBLE", "Event cannot be refunded", 409);
  failScenario("paid-out");
  failScenario("save-error");
  const scope = input.scope === "EVENT" ? event.sessions : event.sessions.filter((session) => input.sessionIds?.includes(session.id));
  const impact = mockRefundImpact(eventId);
  if (impact.sessions.some((session) => session.claimedByRefundRequestId && scope.some((item) => item.id === session.sessionId))) {
    throw new ApiError("CATALOG_REFUND_REQUEST_SCOPE_CONFLICT", "A session is already in an unfinished refund request", 409);
  }
  const now = new Date();
  const paused = scope.filter((session) => session.status === "SCHEDULED" && Date.parse(session.starts_at) > now.getTime()).map((session) => session.id);
  const request: RefundRequestDto = {
    refundRequestId: crypto.randomUUID(), eventId, orgId: mockGetCurrentMembership().data?.organization.id ?? "", organizationName: null,
    eventName: { vi: event.name.vi, en: event.name.en }, scope: input.scope, status: "PENDING_APPROVAL",
    reasonType: input.reasonType, reason: input.reason.trim(), announcementText: input.announcementText.trim(),
    sessions: impact.sessions.filter((session) => scope.some((item) => item.id === session.sessionId)).map(({ sessionId, sessionNo, startsAt, endsAt, status }) => ({ sessionId, sessionNo, startsAt, endsAt, status })),
    pausedSessionIds: paused, settlement: { settlementExists: false, settlementId: null, settlementStatus: null, holdId: null, approvalRevoked: false },
    submittedBy: mockGetCurrentAccount().data.id, submittedAt: now.toISOString(), review: null, feeConfigVersion: null, updatedAt: now.toISOString(),
  };
  const requests = readRequests();
  writeRequests({ ...requests, [eventId]: [request, ...(requests[eventId] ?? [])] });
  if (paused.length) {
    const actor = mockGetCurrentAccount().data;
    mockMutateOrgEvent(eventId, (current) => { current.is_sale_paused = true; current.paused_at = now.toISOString(); current.paused_by_name = actor.display_name; });
  }
  return request;
}

export function mockListRefundRequests(eventId: string): RefundRequestPageDto {
  mockGetOrgEvent(eventId);
  const content = readRequests()[eventId] ?? [];
  return { content, page: 0, size: 100, totalElements: content.length, totalPages: content.length ? 1 : 0 };
}

export function mockGetRefundRequest(eventId: string, refundRequestId: string): RefundRequestDto {
  const request = mockListRefundRequests(eventId).content.find((item) => item.refundRequestId === refundRequestId);
  if (!request) throw new ApiError("CATALOG_REFUND_REQUEST_NOT_FOUND", "Refund request not found", 404);
  return request;
}
