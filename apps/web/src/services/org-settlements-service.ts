import { API_PATHS } from "@/config/api";
import type { AppLocale } from "@/i18n/routing";
import { API_ERROR_CODES, ApiError, isApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import type { LocalizedTextDto } from "@/types/catalog";
import type { OrgSessionStatus, OrgSettlementStatus } from "@/types/organization";
import type {
  OrgDebtPaymentDto, OrgDebtPaymentInput, OrgDebtPaymentStatus, OrgDebtReason, OrgSettlementDebtDto,
  OrgSettlementDto, SettlementLineType,
} from "@/types/org-settlements";

/** Largest page Analytics accepts; the workspace reads every page because it sorts on the client. */
const PAGE_SIZE = 100;

/** Gateway payload of Analytics `SettlementSummaryResponse`. */
interface SettlementSummaryDto {
  id: string;
  eventId: string;
  status: OrgSettlementStatus;
  currency: string;
  grossAmount: number;
  orgNetAmount: number;
  debtAmount: number;
  paidAmount: number;
  calculatedAt: string | null;
  approvedAt: string | null;
  payoutDueAt: string | null;
  /** Milestone D stored on the settlement; absent from older Analytics builds. */
  lastSessionEndsAt?: string | null;
  createdAt: string | null;
}

interface DebtSummaryDto {
  id: string;
  settlementId: string;
  eventId: string;
  amount: number;
  currency: string;
  reason: OrgDebtReason;
  status: "UNPAID" | "PAID";
  paidAmount: number;
  remainingAmount: number;
  createdAt: string | null;
  settledAt: string | null;
}

interface DebtPaymentApiDto {
  id: string;
  debtId: string;
  amount: number;
  currency: string;
  bankTransRef: string;
  paidAt: string;
  status: OrgDebtPaymentStatus;
  rejectedReason: string | null;
  note: string | null;
  recordedAt: string | null;
  verifiedAt: string | null;
}

/** Gateway payload of Analytics `SettlementDetailResponse`. */
interface SettlementDetailDto extends SettlementSummaryDto {
  discountAmount: number;
  organizerDiscountAmount: number;
  platformDiscountAmount: number;
  platformSubsidyAmount: number;
  platformFeeAmount: number;
  gatewayFeeAmount: number;
  refundedAmount: number;
  organizerReceivableAmount: number;
  organizerLiabilityAmount: number;
  remainingPayoutAmount: number;
  activeHolds: { reasonType: string; referenceId: string | null; createdAt: string }[];
  payouts: { id: string; amount: number; currency: string; bankCode: string; bankAccountHolder: string; bankTransRef: string; paidAt: string }[];
  debt: DebtSummaryDto | null;
}

/** Gateway payload of Analytics `SettlementStatementResponse`; only the lines are read from it. */
interface SettlementStatementDto {
  lines: {
    itemType: SettlementLineType;
    sessionName: string | null;
    ticketClassName: string | null;
    quantity: number | null;
    unitPrice: number | null;
    amount: number;
    description: string | null;
  }[];
}

interface PageDto<T> { content: T[]; totalPages: number }

/** Catalog event and session fields the statement header needs. */
interface EventDto { name: LocalizedTextDto }
interface EventSessionDto { endsAt: string; status: OrgSessionStatus }

interface EventInfo { name: string; lastSessionEndsAt: string | null }

const settlementPath = (settlementId: string) => `${API_PATHS.orgSettlements}/${encodeURIComponent(settlementId)}`;
const debtPath = (debtId: string) => `${API_PATHS.orgDebts}/${encodeURIComponent(debtId)}`;
const eventPath = (eventId: string) => `${API_PATHS.orgEvents}/${encodeURIComponent(eventId)}`;

async function readAllPages<T>(path: string, query: URLSearchParams, signal?: AbortSignal): Promise<T[]> {
  const readPage = (page: number) => {
    const params = new URLSearchParams(query);
    params.set("page", String(page));
    params.set("size", String(PAGE_SIZE));
    return apiRequest<PageDto<T>>(`${path}?${params}`, { signal });
  };
  const first = await readPage(0);
  const rest = await Promise.all(Array.from({ length: Math.max(first.data.totalPages - 1, 0) }, (_, index) => readPage(index + 1)));
  return [first, ...rest].flatMap((page) => page.data.content);
}

/**
 * Event name and milestone D (end of the last session that was not cancelled) from Catalog.
 * A deleted event keeps its settlement, so a 404 shows a neutral name instead of failing the page.
 */
async function readEventInfo(eventId: string, locale: AppLocale, signal?: AbortSignal): Promise<EventInfo> {
  try {
    const [event, sessions] = await Promise.all([
      apiRequest<EventDto>(eventPath(eventId), { signal }),
      apiRequest<EventSessionDto[]>(`${eventPath(eventId)}/sessions`, { signal }),
    ]);
    const ends = sessions.data.filter((session) => session.status !== "CANCELLED").map((session) => session.endsAt).sort();
    return { name: event.data.name[locale] || event.data.name.vi, lastSessionEndsAt: ends.at(-1) ?? null };
  } catch (error) {
    if (isApiError(error) && error.status === 404) return { name: "Sự kiện đã bị xóa", lastSessionEndsAt: null };
    throw error;
  }
}

async function readEventInfos(eventIds: string[], locale: AppLocale, signal?: AbortSignal): Promise<Map<string, EventInfo>> {
  const unique = [...new Set(eventIds)];
  const infos = await Promise.all(unique.map((eventId) => readEventInfo(eventId, locale, signal)));
  return new Map(unique.map((eventId, index) => [eventId, infos[index]]));
}

function toDebt(debt: DebtSummaryDto): OrgSettlementDebtDto {
  return {
    id: debt.id, amount: debt.amount, reason: debt.reason, status: debt.status,
    paid_amount: debt.paidAmount, remaining_amount: debt.remainingAmount, settled_at: debt.settledAt, note: null,
  };
}

/** Plain-language reason for ON_HOLD; refund requests are the only hold Catalog places today. */
function holdReason(detail: SettlementDetailDto): string | null {
  if (detail.status !== "ON_HOLD") return null;
  return detail.activeHolds.some((hold) => hold.reasonType === "REFUND_REQUEST")
    ? "Quyết toán đang tạm giữ vì sự kiện có yêu cầu hoàn tiền chưa xử lý xong. Số liệu sẽ được tính lại và duyệt lại trước khi giải ngân."
    : "Quyết toán đang tạm giữ để đối soát. Số liệu sẽ được tính lại và duyệt lại trước khi giải ngân.";
}

function toSettlement(summary: SettlementSummaryDto, event: EventInfo, debt: DebtSummaryDto | null): OrgSettlementDto {
  return {
    id: summary.id, event_id: summary.eventId, event_name: event.name, status: summary.status, currency: "VND",
    last_session_ends_at: summary.lastSessionEndsAt ?? event.lastSessionEndsAt, calculated_at: summary.calculatedAt,
    finalized_at: summary.approvedAt, payout_due_at: summary.payoutDueAt, fee_rate_bp: null,
    gross_amount: summary.grossAmount, org_net_amount: summary.orgNetAmount,
    organizer_receivable_amount: summary.orgNetAmount, organizer_liability_amount: 0,
    debt_amount: summary.debtAmount, platform_discount_amount: 0,
    on_hold_reason: null, note: null, lines: [], payouts: [], debt: debt ? toDebt(debt) : null,
  };
}

/**
 * Lists the organization's settlements with their debts.
 * @throws ApiError `ERR_FORBIDDEN` (403) for members without finance access
 */
export async function fetchOrgSettlements(locale: AppLocale, signal?: AbortSignal): Promise<OrgSettlementDto[]> {
  const [settlements, debts] = await Promise.all([
    readAllPages<SettlementSummaryDto>(API_PATHS.orgSettlements, new URLSearchParams(), signal),
    readAllPages<DebtSummaryDto>(API_PATHS.orgDebts, new URLSearchParams(), signal),
  ]);
  const events = await readEventInfos(settlements.map((settlement) => settlement.eventId), locale, signal);
  const debtBySettlement = new Map(debts.map((debt) => [debt.settlementId, debt]));
  return settlements.map((settlement) => toSettlement(
    settlement, events.get(settlement.eventId) ?? { name: "", lastSessionEndsAt: null }, debtBySettlement.get(settlement.id) ?? null,
  ));
}

export type SettlementReference = { settlementId: string } | { eventId: string };

/** Id of the event's settlement, or null while Analytics has not prepared one. */
export async function fetchEventSettlementId(eventId: string, signal?: AbortSignal): Promise<string | null> {
  const query = new URLSearchParams({ eventId, page: "0", size: "1" });
  const { data } = await apiRequest<PageDto<SettlementSummaryDto>>(`${API_PATHS.orgSettlements}?${query}`, { signal });
  return data.content[0]?.id ?? null;
}

async function resolveSettlementId(reference: SettlementReference, signal?: AbortSignal): Promise<string> {
  if ("settlementId" in reference) return reference.settlementId;
  const settlementId = await fetchEventSettlementId(reference.eventId, signal);
  if (!settlementId) throw new ApiError(API_ERROR_CODES.settlementNotFound, "The event has no settlement yet", 404);
  return settlementId;
}

/**
 * Reads one settlement with its statement lines, payouts and debt.
 * @throws ApiError 404 `ANALYTICS_SETTLEMENT_NOT_FOUND` when absent or not prepared yet for the event
 */
export async function fetchOrgSettlement(reference: SettlementReference, locale: AppLocale, signal?: AbortSignal): Promise<OrgSettlementDto> {
  const settlementId = await resolveSettlementId(reference, signal);
  const [detail, statement] = await Promise.all([
    apiRequest<SettlementDetailDto>(settlementPath(settlementId), { signal }),
    apiRequest<SettlementStatementDto>(`${settlementPath(settlementId)}/statement`, { signal }),
  ]);
  const settlement = detail.data;
  const event = await readEventInfo(settlement.eventId, locale, signal);
  return {
    ...toSettlement(settlement, event, settlement.debt),
    organizer_receivable_amount: settlement.organizerReceivableAmount,
    organizer_liability_amount: settlement.organizerLiabilityAmount,
    platform_discount_amount: settlement.platformDiscountAmount,
    on_hold_reason: holdReason(settlement),
    lines: statement.data.lines.map((line, index) => ({
      id: `${index}-${line.itemType}`, item_type: line.itemType, ticket_class_name: line.ticketClassName, session_name: line.sessionName,
      quantity: line.quantity, unit_price: line.unitPrice, amount: line.amount, description: line.description,
    })),
    // Analytics never returns the account number, so the account column stays masked.
    payouts: settlement.payouts.map((payout) => ({
      id: payout.id, amount: payout.amount, paid_at: payout.paidAt, bank_name: payout.bankCode,
      masked_account_number: "", bank_trans_ref: payout.bankTransRef,
    })),
  };
}

function toPayment(payment: DebtPaymentApiDto): OrgDebtPaymentDto {
  return {
    id: payment.id, amount: payment.amount, bank_trans_ref: payment.bankTransRef, paid_at: payment.paidAt,
    status: payment.status, rejected_reason: payment.rejectedReason, note: payment.note,
    recorded_at: payment.recordedAt, verified_at: payment.verifiedAt,
  };
}

/** Payments submitted for one debt, newest first. */
export async function fetchOrgDebtPayments(debtId: string, signal?: AbortSignal): Promise<OrgDebtPaymentDto[]> {
  const { data } = await apiRequest<{ payments: DebtPaymentApiDto[] }>(debtPath(debtId), { signal });
  return data.payments.map(toPayment);
}

/**
 * Reports a bank transfer for the whole remaining debt, with its proof (PNG, JPEG or PDF).
 * @throws ApiError 409 `ANALYTICS_DEBT_PAYMENT_PENDING`, `ANALYTICS_DEBT_PAYMENT_AMOUNT_MISMATCH`,
 *   `ANALYTICS_DEBT_PAYMENT_BANK_TRANS_REF_TAKEN`, `ANALYTICS_DEBT_ALREADY_PAID`; 400 on invalid fields
 */
export async function submitOrgDebtPayment(debtId: string, input: OrgDebtPaymentInput): Promise<OrgDebtPaymentDto> {
  const body = new FormData();
  body.set("amount", String(input.amount));
  body.set("bankTransRef", input.bankTransRef.trim());
  body.set("paidAt", input.paidAt);
  if (input.note.trim()) body.set("note", input.note.trim());
  body.set("proof", input.proof);
  const { data } = await apiRequest<DebtPaymentApiDto>(`${debtPath(debtId)}/payments`, { method: "POST", body });
  return toPayment(data);
}
