import { z } from "zod";

export const dashboardMetricsApiSchema = z.object({
  gmv: z.number().int(),
  platformFeeRevenue: z.number().int(),
  totalOrders: z.number().int(),
  ticketsSold: z.number().int(),
  ticketsRefunded: z.number().int(),
  newOrganizersCount: z.number().int(),
  newEventsCount: z.number().int(),
});

export type DashboardMetricsApi = z.infer<typeof dashboardMetricsApiSchema>;

export const dashboardSummaryApiSchema = z.object({
  from: z.string(),
  to: z.string(),
  previousFrom: z.string(),
  previousTo: z.string(),
  currency: z.string(),
  current: dashboardMetricsApiSchema,
  previous: dashboardMetricsApiSchema,
});

export type DashboardSummaryApi = z.infer<typeof dashboardSummaryApiSchema>;

export const dashboardGmvPointApiSchema = z.object({
  date: z.string(),
  previousDate: z.string(),
  gmv: z.number().int(),
  previousGmv: z.number().int(),
  platformFeeRevenue: z.number().int(),
  totalOrders: z.number().int(),
  ticketsSold: z.number().int(),
  ticketsRefunded: z.number().int(),
});

export type DashboardGmvPointApi = z.infer<typeof dashboardGmvPointApiSchema>;

export const dashboardGmvApiSchema = z.object({
  from: z.string(),
  to: z.string(),
  previousFrom: z.string(),
  previousTo: z.string(),
  currency: z.string(),
  totalGmv: z.number().int(),
  previousTotalGmv: z.number().int(),
  totalPlatformFeeRevenue: z.number().int(),
  points: z.array(dashboardGmvPointApiSchema),
});

export type DashboardGmvApi = z.infer<typeof dashboardGmvApiSchema>;

export const dashboardTopEventApiSchema = z.object({
  eventId: z.string(),
  organizationId: z.string().nullable(),
  eventNameVi: z.string().nullable(),
  eventNameEn: z.string().nullable(),
  gmv: z.number().int(),
  netAmount: z.number().int(),
  refundedAmount: z.number().int(),
  ticketsSold: z.number().int(),
  ticketsRefunded: z.number().int(),
  platformFeeAmount: z.number().int(),
});

export type DashboardTopEventApi = z.infer<typeof dashboardTopEventApiSchema>;

export const dashboardTopEventsApiSchema = z.object({
  from: z.string(),
  to: z.string(),
  sortBy: z.string(),
  limit: z.number().int(),
  currency: z.string(),
  items: z.array(dashboardTopEventApiSchema),
});

export type DashboardTopEventsApi = z.infer<typeof dashboardTopEventsApiSchema>;

export const settlementStatusApiSchema = z.enum([
  "CALCULATED",
  "ON_HOLD",
  "APPROVED",
  "PARTIALLY_PAID",
  "PAID",
  "CANCELLED",
]);

export const settlementSummaryApiSchema = z.object({
  id: z.string(),
  settlementNumber: z.string().nullable().optional(),
  eventId: z.string(),
  eventNameVi: z.string().nullish(),
  eventNameEn: z.string().nullish(),
  orgId: z.string(),
  organizerName: z.string().nullable().optional(),
  status: settlementStatusApiSchema,
  currency: z.string(),
  grossAmount: z.number().int(),
  orgNetAmount: z.number().int(),
  debtAmount: z.number().int(),
  paidAmount: z.number().int(),
  remainingPayoutAmount: z.number().int(),
  activeHoldCount: z.number().int(),
  calculatedAt: z.string().nullable(),
  approvedAt: z.string().nullable(),
  payoutDueAt: z.string().nullable(),
  /** Milestone D: end of the last session not cancelled; null when every session was cancelled. */
  lastSessionEndsAt: z.string().nullish(),
  createdAt: z.string(),
});

export type SettlementSummaryApi = z.infer<typeof settlementSummaryApiSchema>;

export const settlementPageApiSchema = z.object({
  content: z.array(settlementSummaryApiSchema),
  page: z.number().int(),
  size: z.number().int(),
  totalElements: z.number().int(),
  totalPages: z.number().int(),
});

export type SettlementPageApi = z.infer<typeof settlementPageApiSchema>;

export const settlementLineApiSchema = z.object({
  id: z.string(),
  itemType: z.string(),
  sessionId: z.string().nullable(),
  sessionName: z.string().nullable(),
  sessionStartAt: z.string().nullable(),
  ticketClassId: z.string().nullable(),
  ticketClassName: z.string().nullable(),
  quantity: z.number().int().nullable(),
  unitPrice: z.number().int().nullable(),
  amount: z.number().int(),
  description: z.string().nullable(),
});

export type SettlementLineApi = z.infer<typeof settlementLineApiSchema>;

export const settlementHoldApiSchema = z.object({
  id: z.string(),
  settlementId: z.string(),
  reasonType: z.enum(["REFUND_REQUEST", "MANUAL_REVIEW", "DISPUTE", "BANK_ACCOUNT_CHANGE"]),
  referenceId: z.string().nullable(),
  status: z.enum(["ACTIVE", "RELEASED"]),
  note: z.string().nullable(),
  createdBy: z.string().nullable(),
  createdAt: z.string(),
  releasedAt: z.string().nullable(),
});

export type SettlementHoldApi = z.infer<typeof settlementHoldApiSchema>;

export const settlementPayoutApiSchema = z.object({
  id: z.string(),
  settlementId: z.string(),
  amount: z.number().int(),
  currency: z.string(),
  bankCode: z.string().nullable(),
  bankAccountHolder: z.string().nullable(),
  bankTransRef: z.string(),
  proofFileKey: z.string().nullable(),
  /** Short-lived download link for the private proof; null when none was attached. */
  proofUrl: z.string().nullish(),
  paidAt: z.string(),
  recordedBy: z.string().nullable(),
  recordedAt: z.string(),
  note: z.string().nullable(),
});

export type SettlementPayoutApi = z.infer<typeof settlementPayoutApiSchema>;

export const settlementRevocationApiSchema = z.object({
  id: z.string(),
  approvedBy: z.string().nullable(),
  approvedAt: z.string().nullable(),
  revokedAt: z.string(),
  revokeReason: z.string(),
  refundRequestId: z.string().nullable(),
});

export type SettlementRevocationApi = z.infer<typeof settlementRevocationApiSchema>;

export const settlementNoteApiSchema = z.object({
  id: z.string(),
  settlementId: z.string(),
  authorId: z.string(),
  content: z.string(),
  createdAt: z.string(),
});

export type SettlementNoteApi = z.infer<typeof settlementNoteApiSchema>;

export const debtPaymentStatusApiSchema = z.enum(["PENDING_VERIFICATION", "VERIFIED", "REJECTED"]);

export const debtStatusApiSchema = z.enum(["UNPAID", "PAID"]);

export const debtSummaryApiSchema = z.object({
  id: z.string(),
  settlementId: z.string().nullable(),
  settlementNumber: z.string().nullable().optional(),
  orgId: z.string(),
  organizerName: z.string().nullable().optional(),
  eventId: z.string(),
  eventNameVi: z.string().nullish(),
  eventNameEn: z.string().nullish(),
  amount: z.number().int(),
  currency: z.string(),
  reason: z.string(),
  status: debtStatusApiSchema,
  verifiedAmount: z.number().int(),
  remainingAmount: z.number().int(),
  createdAt: z.string(),
  settledAt: z.string().nullable(),
});

export type DebtSummaryApi = z.infer<typeof debtSummaryApiSchema>;

export const settlementDetailApiSchema = z.object({
  id: z.string(),
  settlementNumber: z.string().nullable().optional(),
  eventId: z.string(),
  eventNameVi: z.string().nullish(),
  eventNameEn: z.string().nullish(),
  orgId: z.string(),
  organizerName: z.string().nullable().optional(),
  status: settlementStatusApiSchema,
  currency: z.string(),
  grossAmount: z.number().int(),
  discountAmount: z.number().int(),
  organizerDiscountAmount: z.number().int(),
  platformDiscountAmount: z.number().int(),
  platformSubsidyAmount: z.number().int(),
  platformFeeAmount: z.number().int(),
  gatewayFeeAmount: z.number().int(),
  refundedAmount: z.number().int(),
  organizerReceivableAmount: z.number().int(),
  organizerLiabilityAmount: z.number().int(),
  orgNetAmount: z.number().int(),
  debtAmount: z.number().int(),
  paidAmount: z.number().int(),
  remainingPayoutAmount: z.number().int(),
  approvedBy: z.string().nullable(),
  approvedAt: z.string().nullable(),
  calculatedAt: z.string().nullable(),
  payoutDueAt: z.string().nullable(),
  /** Milestone D: end of the last session not cancelled; null when every session was cancelled. */
  lastSessionEndsAt: z.string().nullish(),
  onHoldReason: z.string().nullable(),
  createdAt: z.string(),
  lines: z.array(settlementLineApiSchema),
  holds: z.array(settlementHoldApiSchema),
  payouts: z.array(settlementPayoutApiSchema),
  approvalRevocations: z.array(settlementRevocationApiSchema),
  notes: z.array(settlementNoteApiSchema),
  debt: debtSummaryApiSchema.nullable(),
});

export type SettlementDetailApi = z.infer<typeof settlementDetailApiSchema>;

export const settlementExportApiSchema = z.object({
  exportId: z.string(),
  status: z.enum(["PENDING", "PROCESSING", "COMPLETED", "FAILED"]),
  fileName: z.string().nullable(),
  rowCount: z.number().int(),
  downloadUrl: z.string().nullable(),
  createdAt: z.string(),
  completedAt: z.string().nullable(),
});

export type SettlementExportApi = z.infer<typeof settlementExportApiSchema>;

export const debtPaymentApiSchema = z.object({
  id: z.string(),
  debtId: z.string(),
  amount: z.number().int(),
  currency: z.string(),
  bankTransRef: z.string(),
  proofFileKey: z.string().nullable(),
  proofUrl: z.string().nullable(),
  paidAt: z.string(),
  status: debtPaymentStatusApiSchema,
  submittedBy: z.string().nullable(),
  verifiedBy: z.string().nullable(),
  verifiedAt: z.string().nullable(),
  rejectedReason: z.string().nullable(),
  recordedAt: z.string(),
  note: z.string().nullable(),
});

export type DebtPaymentApi = z.infer<typeof debtPaymentApiSchema>;

export const debtPageApiSchema = z.object({
  content: z.array(debtSummaryApiSchema),
  page: z.number().int(),
  size: z.number().int(),
  totalElements: z.number().int(),
  totalPages: z.number().int(),
});

export type DebtPageApi = z.infer<typeof debtPageApiSchema>;

export const debtDetailApiSchema = debtSummaryApiSchema.extend({
  note: z.string().nullable(),
  payments: z.array(debtPaymentApiSchema),
});

export type DebtDetailApi = z.infer<typeof debtDetailApiSchema>;

export const refundBatchItemStatusApiSchema = z.enum([
  "PENDING",
  "WAITING_EXISTING_REFUND",
  "PROCESSING",
  "WAITING_PROVIDER_CONFIRMATION",
  "RETRY_SCHEDULED",
  "ACTION_REQUIRED",
  "SUCCEEDED",
]);

export const refundBatchStatusApiSchema = z.enum([
  "PREPARING",
  "AWAITING_FUNDING",
  "PROCESSING",
  "ACTION_REQUIRED",
  "COMPLETED",
]);

export const refundBatchItemApiSchema = z.object({
  itemId: z.string(),
  refundBatchId: z.string(),
  refundRequestId: z.string(),
  orderId: z.string(),
  sessionId: z.string(),
  reasonType: z.string(),
  status: refundBatchItemStatusApiSchema,
  targetRefundAmount: z.number().int(),
  previousRefundedAmount: z.number().int(),
  refundAmount: z.number().int(),
  currency: z.string(),
  idempotencyKey: z.string().nullable(),
  paymentRefundId: z.string().nullable(),
  paymentAttemptCount: z.number().int(),
  manualRetryCount: z.number().int(),
  nextRetryAt: z.string().nullable(),
  processingStartedAt: z.string().nullable(),
  succeededAt: z.string().nullable(),
  failedAt: z.string().nullable(),
  lastErrorCode: z.string().nullable(),
  lastErrorMessage: z.string().nullable(),
  actionRequiredReason: z.string().nullable(),
  updatedAt: z.string(),
});

export type RefundBatchItemApi = z.infer<typeof refundBatchItemApiSchema>;

export const refundBatchProgressApiSchema = z.object({
  refundBatchId: z.string(),
  refundRequestId: z.string(),
  eventId: z.string(),
  orgId: z.string(),
  sessionIds: z.array(z.string()),
  reasonType: z.string(),
  feeConfigVersion: z.string().nullable(),
  status: refundBatchStatusApiSchema,
  currency: z.string(),
  totalItems: z.number().int(),
  pendingItems: z.number().int(),
  waitingExistingRefundItems: z.number().int(),
  processingItems: z.number().int(),
  waitingProviderConfirmationItems: z.number().int(),
  retryScheduledItems: z.number().int(),
  actionRequiredItems: z.number().int(),
  succeededItems: z.number().int(),
  totalTargetRefundAmount: z.number().int(),
  totalAdditionalRefundAmount: z.number().int(),
  succeededTargetRefundAmount: z.number().int(),
  preparedAt: z.string().nullable(),
  startedAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  items: z.array(refundBatchItemApiSchema),
});

export type RefundBatchProgressApi = z.infer<typeof refundBatchProgressApiSchema>;
