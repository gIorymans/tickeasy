import type {
  SettlementDetailApi,
  SettlementPageApi,
  SettlementPayoutApi,
  SettlementSummaryApi,
} from "@/types/admin-api";
import type {
  ConfirmPayoutPayload,
  SettlementDetailDto,
  SettlementLedgerDto,
  SettlementListMeta,
  SettlementListQuery,
  SettlementPayoutRecordDto,
  SettlementRowDto,
  SettlementSortKey,
  SettlementStatus,
  SettlementTicketClassBreakdownDto,
} from "@/types/admin";

const DAY_MS = 86_400_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SETTLEMENT_STATUSES: readonly SettlementStatus[] = [
  "CALCULATED",
  "ON_HOLD",
  "APPROVED",
  "PARTIALLY_PAID",
  "PAID",
  "CANCELLED",
];

const SORT_FIELDS: Record<SettlementSortKey, string> = {
  payoutDueAt: "payoutDueAt",
  dMilestone: "calculatedAt",
  netRevenue: "orgNetAmount",
  debtAmount: "debtAmount",
  eventName: "createdAt",
  organizerName: "createdAt",
};

export function isUuid(value: string | null | undefined): boolean {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

function milestoneOf(calculatedAt: string | null, payoutDueAt: string | null) {
  if (!calculatedAt || !payoutDueAt) {
    return { days: 0, label: "D+0" };
  }
  const days = Math.max(
    0,
    Math.round((Date.parse(payoutDueAt) - Date.parse(calculatedAt)) / DAY_MS),
  );
  return { days, label: `D+${days}` };
}

type SettlementRowSource = Pick<
  SettlementSummaryApi,
  | "id"
  | "settlementNumber"
  | "eventId"
  | "eventNameVi"
  | "eventNameEn"
  | "orgId"
  | "organizerName"
  | "status"
  | "grossAmount"
  | "orgNetAmount"
  | "debtAmount"
  | "paidAmount"
  | "remainingPayoutAmount"
  | "calculatedAt"
  | "approvedAt"
  | "payoutDueAt"
  | "createdAt"
> & { activeHoldCount?: number };

function toSettlementRow(row: SettlementRowSource): SettlementRowDto {
  const milestone = milestoneOf(row.calculatedAt, row.payoutDueAt);
  return {
    id: row.id,
    settlement_number: row.settlementNumber || row.id,
    event_id: row.eventId,
    event_name: row.eventNameVi || row.eventNameEn || row.eventId,
    organizer_id: row.orgId,
    organizer_name: row.organizerName || row.orgId,
    d_milestone: milestone.days,
    d_milestone_label: milestone.label,
    payout_due_at: row.payoutDueAt ?? row.createdAt,
    gross_revenue: row.grossAmount,
    net_revenue: row.orgNetAmount,
    debt_amount: row.debtAmount,
    status: row.status,
    hold_reason: null,
    paid_amount: row.paidAmount,
    payout_amount: row.remainingPayoutAmount,
    has_pending_bank_change: false,
    created_at: row.createdAt,
  };
}

function emptyCounts(): Record<SettlementStatus, number> {
  return {
    CALCULATED: 0,
    ON_HOLD: 0,
    APPROVED: 0,
    PARTIALLY_PAID: 0,
    PAID: 0,
    CANCELLED: 0,
  };
}

export function toSettlementListData(
  page: SettlementPageApi,
  query: SettlementListQuery,
): { items: SettlementRowDto[]; meta: SettlementListMeta } {
  const counts = emptyCounts();
  if (SETTLEMENT_STATUSES.includes(query.status)) {
    counts[query.status] = page.totalElements;
  }
  return {
    items: page.content.map(toSettlementRow),
    meta: {
      total: page.totalElements,
      counts_by_status: counts,
      near_payout_due_count: 0,
    },
  };
}

export function toSettlementQuery(query: SettlementListQuery): string {
  const params = new URLSearchParams({
    page: String(Math.max(0, query.page - 1)),
    size: String(Math.max(1, query.pageSize)),
    sortBy: SORT_FIELDS[query.sort] ?? "createdAt",
    sortDirection: query.direction === "asc" ? "ASC" : "DESC",
  });
  if (query.status) params.set("status", query.status);
  if (query.keyword?.trim()) params.set("keyword", query.keyword.trim());
  if (isUuid(query.organizer)) params.set("orgId", query.organizer ?? "");
  if (isUuid(query.event)) params.set("eventId", query.event ?? "");
  if (query.nearPayoutDue) params.set("nearPayoutDue", "true");
  return params.toString();
}

function toLedger(detail: SettlementDetailApi): SettlementLedgerDto {
  const organizerDiscount = detail.organizerDiscountAmount;
  const platformSubsidy = detail.platformSubsidyAmount;
  const platformFee = detail.platformFeeAmount;
  const gatewayFee = detail.gatewayFeeAmount;
  const refunded = detail.refundedAmount;
  const debt = detail.debtAmount;
  const subtotal =
    detail.grossAmount - organizerDiscount + platformSubsidy - platformFee - gatewayFee - refunded - debt;
  const platformFeePercent =
    detail.grossAmount > 0 ? Math.round((platformFee * 100) / detail.grossAmount) : undefined;
  return {
    gross_revenue: detail.grossAmount,
    organizer_discount: organizerDiscount,
    platform_discount_subsidy: platformSubsidy,
    platform_fee: platformFee,
    platform_fee_percent: platformFeePercent,
    payment_gateway_fee: gatewayFee,
    refund_amount_to_buyers: refunded,
    organizer_refund_share: 0,
    event_cancellation_debt: debt,
    adjustments: detail.orgNetAmount - subtotal,
    adjustment_reason: null,
    net_revenue: detail.orgNetAmount,
  };
}

function toTicketClassLines(detail: SettlementDetailApi): SettlementTicketClassBreakdownDto[] {
  return detail.lines
    .filter((line) => line.itemType === "TICKET_SALE")
    .map((line) => ({
      id: line.id,
      name: line.ticketClassName ?? line.sessionName ?? line.itemType,
      zone_name: null,
      quantity_sold: line.quantity ?? 0,
      unit_price: line.unitPrice ?? 0,
      total_amount: line.amount,
    }));
}

function toPayout(payout: SettlementPayoutApi): SettlementPayoutRecordDto {
  return {
    id: payout.id,
    amount: payout.amount,
    recipient_account: {
      bank_name: payout.bankCode ?? "",
      account_number: "",
      account_holder: payout.bankAccountHolder ?? "",
    },
    reference_code: payout.bankTransRef,
    transferred_at: payout.paidAt,
    created_by: { account_id: payout.recordedBy ?? "", name: payout.recordedBy ?? "" },
    document_url: payout.proofFileKey?.startsWith("http") ? payout.proofFileKey : null,
    note: payout.note,
  };
}

export function toSettlementDetail(detail: SettlementDetailApi): SettlementDetailDto {
  const base = toSettlementRow(detail);
  const activeHold = detail.holds.find((hold) => hold.status === "ACTIVE");
  const latestNote = detail.notes.reduce<SettlementDetailApi["notes"][number] | null>(
    (latest, note) => (!latest || note.createdAt > latest.createdAt ? note : latest),
    null,
  );
  return {
    ...base,
    hold_reason: activeHold?.note ?? activeHold?.reasonType ?? detail.onHoldReason ?? null,
    has_pending_bank_change: false,
    pending_bank_change_id: null,
    ledger: toLedger(detail),
    ticket_classes: toTicketClassLines(detail),
    payouts: detail.payouts.map(toPayout),
    accountant_notes: latestNote?.content ?? null,
    accountant_notes_updated_at: latestNote?.createdAt ?? null,
    accountant_notes_updated_by: latestNote
      ? { account_id: latestNote.authorId, name: latestNote.authorId }
      : null,
    held_at: activeHold?.createdAt ?? null,
    held_by: activeHold?.createdBy
      ? { account_id: activeHold.createdBy, name: activeHold.createdBy }
      : null,
    approved_at: detail.approvedAt,
    approved_by: detail.approvedBy
      ? { account_id: detail.approvedBy, name: detail.approvedBy }
      : null,
  };
}

export function activeHoldId(detail: SettlementDetailApi): string | null {
  return detail.holds.find((hold) => hold.status === "ACTIVE")?.id ?? null;
}

export function toHoldBody(reason: string): string {
  return JSON.stringify({ reasonType: "MANUAL_REVIEW", note: reason });
}

export function toPayoutBody(payload: ConfirmPayoutPayload): string {
  return JSON.stringify({
    amount: payload.amount,
    bankTransRef: payload.referenceCode,
    paidAt: payload.transferredAt,
    ...(payload.documentUrl ? { proofFileKey: payload.documentUrl } : {}),
    ...(payload.note ? { note: payload.note } : {}),
  });
}

export function toNoteBody(content: string): string {
  return JSON.stringify({ content });
}

export function toSettlementExportBody(filters: {
  status?: SettlementStatus | null;
  organizer?: string | null;
  event?: string | null;
  keyword?: string | null;
}): string {
  const body: Record<string, string> = {};
  if (filters.status) body.status = filters.status;
  if (isUuid(filters.organizer)) body.orgId = filters.organizer ?? "";
  if (isUuid(filters.event)) body.eventId = filters.event ?? "";
  if (filters.keyword?.trim()) body.keyword = filters.keyword.trim();
  return JSON.stringify(body);
}
