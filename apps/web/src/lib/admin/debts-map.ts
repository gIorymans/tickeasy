import type { DebtDetailApi, DebtPageApi, DebtPaymentApi, DebtSummaryApi } from "@/types/admin-api";
import type {
  DebtDetailDto,
  DebtListMeta,
  DebtListQuery,
  DebtPaymentRecordDto,
  DebtReasonType,
  DebtRowDto,
  DebtSortKey,
  DebtStatus,
  RecordDebtPaymentPayload,
} from "@/types/admin";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: string | null | undefined): boolean {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

const SORT_FIELDS: Record<DebtSortKey, string> = {
  createdAt: "createdAt",
  incurredAt: "createdAt",
  amount: "amount",
  paidAmount: "amount",
  remainingAmount: "amount",
  organizerName: "createdAt",
  eventName: "createdAt",
};

/** Analytics names of the reasons the queue can be filtered by. */
const REASON_PARAM: Partial<Record<DebtReasonType, string>> = {
  EVENT_CANCELLATION: "EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION",
  ADJUSTMENT: "BUYER_CANCELLATION_FEE_SHORTFALL",
};

const STATUS_PARAM: Record<DebtStatus, string | null> = {
  UNPAID: "UNPAID",
  PARTIALLY_PAID: "UNPAID",
  PAID: "PAID",
  CANCELLED: null,
};

function toReasonType(reason: string): DebtReasonType {
  if (reason === "EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION") return "EVENT_CANCELLATION";
  if (reason === "BUYER_CANCELLATION_FEE_SHORTFALL") return "ADJUSTMENT";
  return "OTHER";
}

function toDebtRow(row: DebtSummaryApi): DebtRowDto {
  return {
    id: row.id,
    debt_code: row.id,
    organizer_id: row.orgId,
    organizer_name: row.organizerName?.trim() || row.orgId,
    event_id: row.eventId,
    event_name: row.eventNameVi?.trim() || row.eventNameEn?.trim() || row.eventId,
    settlement_id: row.settlementId,
    settlement_number: row.settlementNumber?.trim() || row.settlementId,
    reason_type: toReasonType(row.reason),
    reason_detail: null,
    amount: row.amount,
    paid_amount: row.verifiedAmount,
    remaining_amount: row.remainingAmount,
    status: row.status,
    incurred_at: row.createdAt,
    created_at: row.createdAt,
  };
}

function emptyCounts(): Record<DebtStatus, number> {
  return { UNPAID: 0, PARTIALLY_PAID: 0, PAID: 0, CANCELLED: 0 };
}

export function toDebtListData(
  page: DebtPageApi,
  query: DebtListQuery,
): { items: DebtRowDto[]; meta: DebtListMeta } {
  const counts = emptyCounts();
  counts[query.status] = page.totalElements;
  return {
    items: page.content.map(toDebtRow),
    meta: {
      total: page.totalElements,
      page: page.page + 1,
      page_size: page.size,
      has_next: page.page + 1 < page.totalPages,
      counts_by_status: counts,
      total_uncollected_amount: page.content.reduce(
        (total, row) => total + row.remainingAmount,
        0,
      ),
    },
  };
}

export function toDebtQuery(query: DebtListQuery): string {
  const params = new URLSearchParams({
    page: String(Math.max(0, (query.page ?? 1) - 1)),
    size: String(Math.max(1, query.pageSize ?? 25)),
    sortBy: SORT_FIELDS[query.sort ?? "createdAt"] ?? "createdAt",
    sortDirection: query.direction === "asc" ? "ASC" : "DESC",
  });
  const status = STATUS_PARAM[query.status];
  if (status) params.set("status", status);
  if (query.organizer && isUuid(query.organizer)) params.set("orgId", query.organizer);
  if (query.keyword?.trim()) params.set("keyword", query.keyword.trim());
  const reason = query.reason ? REASON_PARAM[query.reason as DebtReasonType] : undefined;
  if (reason) params.set("reason", reason);
  return params.toString();
}

function toPayment(payment: DebtPaymentApi, index: number, total: number): DebtPaymentRecordDto {
  return {
    id: payment.id,
    debt_id: payment.debtId,
    installment_no: total - index,
    amount: payment.amount,
    reference_code: payment.bankTransRef,
    paid_at: payment.paidAt,
    transferred_at: payment.paidAt,
    recorded_by: { account_id: payment.submittedBy ?? "", name: payment.submittedBy ?? "" },
    note: payment.note,
    document_url: payment.proofUrl,
    created_at: payment.recordedAt,
    status: payment.status,
    verified_at: payment.verifiedAt,
    rejected_reason: payment.rejectedReason,
  };
}

export function toDebtDetail(detail: DebtDetailApi): DebtDetailDto {
  const total = detail.payments.length;
  return {
    ...toDebtRow(detail),
    reason_detail: detail.note ?? null,
    payments: detail.payments.map((payment, index) => toPayment(payment, index, total)),
    cancellation_note: null,
    cancelled_at: null,
    cancelled_by: null,
  };
}

export function toDebtPaymentForm(payload: RecordDebtPaymentPayload): FormData {
  const form = new FormData();
  form.set("amount", String(payload.amount));
  form.set("bankTransRef", payload.reference_code);
  form.set("paidAt", payload.paid_at ?? new Date().toISOString());
  if (payload.note?.trim()) form.set("note", payload.note.trim());
  if (payload.proof) form.set("proof", payload.proof, payload.proof.name);
  return form;
}

export function toRejectBody(reason: string): string {
  return JSON.stringify({ reason });
}
