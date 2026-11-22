/** Organizer refund requests (organizer-refund-request-flow.md), as Catalog returns them. */

export type RefundRequestStatus =
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "PROCESSING"
  | "ACTION_REQUIRED"
  | "COMPLETED";

export type RefundRequestScope = "EVENT" | "SESSIONS";

export type RefundReasonType =
  | "SESSION_CANCELLED"
  | "EVENT_CANCELLED"
  | "EVENT_INTERRUPTED"
  | "ORGANIZER_COMPENSATION";

export type RefundSessionStatus = "SCHEDULED" | "CANCELLED" | "COMPLETED";

/** Statuses that still hold their sessions; a new request may not include those sessions. */
export const UNFINISHED_REFUND_STATUSES: readonly RefundRequestStatus[] = [
  "PENDING_APPROVAL",
  "APPROVED",
  "PROCESSING",
  "ACTION_REQUIRED",
];

/** One session of `GET .../refund-impact`; amounts in VND. */
export interface RefundImpactSessionDto {
  sessionId: string;
  sessionNo: number | null;
  startsAt: string | null;
  endsAt: string | null;
  status: RefundSessionStatus | null;
  /** Unfinished request already covering the session; a new request including it is refused. */
  claimedByRefundRequestId: string | null;
  orderCount: number;
  ticketCount: number;
  paidAmount: number;
  alreadyRefundedAmount: number;
  refundAmount: number;
  waivedPlatformFeeAmount: number;
  estimatedGatewayPaymentFeeAmount: number;
  estimatedGatewayRefundFeeAmount: number;
  estimatedOrganizerDebtAmount: number;
}

export interface RefundImpactDto {
  eventId: string;
  currency: string;
  feeRates: { gatewayPaymentFeeRateBp: number; gatewayRefundFeeRateBp: number; financeConfigVersion: string | null };
  sessions: RefundImpactSessionDto[];
  totals: {
    sessionCount: number;
    orderCount: number;
    ticketCount: number;
    paidAmount: number;
    alreadyRefundedAmount: number;
    refundAmount: number;
    waivedPlatformFeeAmount: number;
    estimatedGatewayPaymentFeeAmount: number;
    estimatedGatewayRefundFeeAmount: number;
    estimatedOrganizerDebtAmount: number;
  };
  /** Null when Analytics could not be reached; the submission checks it again. */
  settlement: {
    settlementExists: boolean;
    settlementId: string | null;
    settlementStatus: string | null;
    paidAmount: number;
    refundAllowed: boolean;
  } | null;
}

export interface CreateRefundRequestInput {
  scope: RefundRequestScope;
  /** Required for scope SESSIONS, absent for scope EVENT. */
  sessionIds?: string[];
  reasonType: RefundReasonType;
  reason: string;
  announcementText: string;
}

export interface RefundRequestDto {
  refundRequestId: string;
  eventId: string;
  orgId: string;
  /** Filled on admin endpoints only; null when Identity cannot be reached. */
  organizationName: string | null;
  eventName: { vi: string | null; en: string | null } | null;
  scope: RefundRequestScope;
  status: RefundRequestStatus;
  reasonType: RefundReasonType;
  reason: string;
  announcementText: string;
  sessions: {
    sessionId: string;
    sessionNo: number | null;
    startsAt: string | null;
    endsAt: string | null;
    status: RefundSessionStatus | null;
  }[];
  pausedSessionIds: string[];
  settlement: {
    settlementExists: boolean;
    settlementId: string | null;
    settlementStatus: string | null;
    holdId: string | null;
    approvalRevoked: boolean;
  } | null;
  submittedBy: string;
  submittedAt: string;
  review: { decision: RefundRequestStatus; reviewedBy: string; reviewedAt: string; note: string | null } | null;
  feeConfigVersion: string | null;
  updatedAt: string;
}

/** Spring `PageResponse`: zero-based page. */
export interface RefundRequestPageDto {
  content: RefundRequestDto[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Cancellation quote shown in the organizer dialog. */
export interface RefundImpactView {
  affectedTickets: number;
  refundAmount: number;
  alreadyRefundedAmount: number;
  waivedPlatformFeeAmount: number;
  estimatedDebtAmount: number;
  /** True when the scope contains the last session still on the schedule. */
  changesSettlementDate: boolean;
  /** End of the last session left after the cancellation; null when none remains. */
  settlementEndsAt: string | null;
  /** Unfinished request already covering part of the scope. */
  claimedByRefundRequestId: string | null;
  /** False once the settlement has a payout; null when Analytics did not answer. */
  refundAllowed: boolean | null;
}
