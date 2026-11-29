import { API_PATHS } from "@/config/api";
import { isApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import type { SpringPageDto } from "@/lib/api/types";
import { matchesSearchTerm } from "@/lib/admin/search-match";
import { fetchOrganization } from "@/services/admin-organization-service";
import type {
  DebtDetailDto,
  DebtListMeta,
  DebtPaymentRecordDto,
  DebtReasonType,
  DebtRowDto,
  DebtSortKey,
  DebtStatus,
  OrganizationDetailDto,
  SettlementDetailDto,
  SettlementListMeta,
  SettlementPayoutRecordDto,
  SettlementRowDto,
  SettlementSortKey,
  SettlementStatus,
} from "@/types/admin";

/**
 * Admin settlements and debts on Analytics. Analytics only stores ids, so every row is completed
 * with the event name from Catalog and the organization (name, payout account) from Identity. The
 * queues are small (one settlement per event), so each list reads every record once and filters,
 * sorts and pages in the browser; that keeps the filters the screens offer that Analytics has no
 * parameter for (milestone, payout soon, sort by name).
 */

const PAGE_SIZE = 100;
/** Stops paging after this many records. */
const PAGE_LIMIT = 20;
const DAY_MS = 86_400_000;
/** "Sắp đến hạn giải ngân": three days or less left, or overdue. */
const NEAR_PAYOUT_MS = 3 * DAY_MS;
const JSON_HEADERS = { "Content-Type": "application/json" };

// ---------------------------------------------------------------------------
// Analytics payloads
// ---------------------------------------------------------------------------

interface SettlementSummaryApiDto {
  id: string;
  eventId: string;
  orgId: string;
  status: SettlementStatus;
  grossAmount: number;
  orgNetAmount: number;
  debtAmount: number;
  paidAmount: number;
  remainingPayoutAmount: number;
  activeHoldCount: number;
  calculatedAt: string | null;
  approvedAt: string | null;
  payoutDueAt: string | null;
  createdAt: string;
}

interface SettlementHoldApiDto {
  id: string;
  reasonType: "REFUND_REQUEST" | "MANUAL_REVIEW" | "DISPUTE" | "BANK_ACCOUNT_CHANGE";
  referenceId: string | null;
  status: "ACTIVE" | "RELEASED";
  note: string | null;
  createdBy: string | null;
  createdAt: string;
}

interface SettlementPayoutApiDto {
  id: string;
  amount: number;
  bankCode: string | null;
  bankAccountHolder: string | null;
  bankTransRef: string;
  proofFileKey: string | null;
  paidAt: string;
  recordedBy: string;
  recordedAt: string;
  note: string | null;
}

interface SettlementNoteApiDto {
  id: string;
  authorId: string;
  content: string;
  createdAt: string;
}

interface SettlementDetailApiDto extends SettlementSummaryApiDto {
  organizerDiscountAmount: number;
  platformSubsidyAmount: number;
  platformFeeAmount: number;
  gatewayFeeAmount: number;
  refundedAmount: number;
  approvedBy: string | null;
  onHoldReason: string | null;
  holds: SettlementHoldApiDto[];
  payouts: SettlementPayoutApiDto[];
  notes: SettlementNoteApiDto[];
}

interface DebtSummaryApiDto {
  id: string;
  settlementId: string | null;
  orgId: string;
  eventId: string;
  amount: number;
  reason: "EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION" | "BUYER_CANCELLATION_FEE_SHORTFALL" | string;
  status: "UNPAID" | "PAID";
  verifiedAmount: number;
  remainingAmount: number;
  createdAt: string;
  settledAt: string | null;
}

interface DebtPaymentApiDto {
  id: string;
  debtId: string;
  amount: number;
  bankTransRef: string;
  proofUrl: string | null;
  paidAt: string;
  status: "PENDING_VERIFICATION" | "VERIFIED" | "REJECTED";
  submittedBy: string | null;
  verifiedBy: string | null;
  recordedAt: string;
  note: string | null;
}

interface DebtDetailApiDto extends DebtSummaryApiDto {
  note: string | null;
  payments: DebtPaymentApiDto[];
}

/** The part of Catalog's `AdminEventSubmissionDetailResponse` the queues need. */
interface EventLookupApiDto {
  name: { vi: string | null; en: string | null } | null;
  feeRateBp: number | null;
  sessions: { endsAt: string | null }[];
}

interface EventInfo {
  name: string;
  feeRateBp: number | null;
  /** End of the last session, the D of "D+N". */
  lastEndsAt: string | null;
}

// ---------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------

async function readAll<T>(path: string, params: URLSearchParams, signal?: AbortSignal): Promise<T[]> {
  const items: T[] = [];
  for (let page = 0; page < PAGE_LIMIT; page += 1) {
    const query = new URLSearchParams(params);
    query.set("page", String(page));
    query.set("size", String(PAGE_SIZE));
    const { data } = await apiRequest<SpringPageDto<T>>(`${path}?${query}`, { signal });
    items.push(...data.content);
    if (page + 1 >= data.totalPages) break;
  }
  return items;
}

/** Reads each id once; a record that cannot be read maps to null instead of failing the screen. */
async function lookup<T>(ids: string[], read: (id: string) => Promise<T | null>, signal?: AbortSignal): Promise<Map<string, T | null>> {
  const entries = await Promise.all(
    [...new Set(ids)].map(async (id) => {
      try {
        return [id, await read(id)] as const;
      } catch (error) {
        if (signal?.aborted) throw error;
        return [id, null] as const;
      }
    }),
  );
  return new Map(entries);
}

async function readEvent(eventId: string, signal?: AbortSignal): Promise<EventInfo | null> {
  const { data } = await apiRequest<EventLookupApiDto>(
    `${API_PATHS.adminEventSubmissions}/${encodeURIComponent(eventId)}`,
    { signal },
  );
  const ends = data.sessions.map((session) => session.endsAt).filter((end): end is string => Boolean(end)).sort();
  return {
    name: data.name?.vi ?? data.name?.en ?? eventId,
    feeRateBp: data.feeRateBp,
    lastEndsAt: ends.at(-1) ?? null,
  };
}

interface Context {
  events: Map<string, EventInfo | null>;
  organizations: Map<string, OrganizationDetailDto | null>;
}

async function loadContext(eventIds: string[], orgIds: string[], signal?: AbortSignal): Promise<Context> {
  const [events, organizations] = await Promise.all([
    lookup(eventIds, (id) => readEvent(id, signal), signal),
    lookup(orgIds, (id) => fetchOrganization(id, signal), signal),
  ]);
  return { events, organizations };
}

const organizationName = (context: Context, id: string) => {
  const organization = context.organizations.get(id);
  return organization ? organization.display_name || organization.legal_name : id;
};
const eventName = (context: Context, id: string) => context.events.get(id)?.name ?? id;

/** Analytics ids are UUIDs; the first block is enough for people to tell records apart. */
const shortCode = (prefix: string, id: string) => `${prefix}-${id.slice(0, 8).toUpperCase()}`;

const actor = (accountId: string | null) => (accountId ? { account_id: accountId, name: accountId.slice(0, 8) } : null);

// ---------------------------------------------------------------------------
// Settlements
// ---------------------------------------------------------------------------

export interface SettlementListQuery {
  status: SettlementStatus;
  keyword?: string;
  organizer?: string | null;
  event?: string | null;
  dMilestone?: string | null;
  nearPayoutDue?: boolean;
  sort: SettlementSortKey;
  direction: "asc" | "desc";
  page: number;
  pageSize: number;
}

export interface FilterOption {
  id: string;
  name: string;
}

export interface SettlementListPayload {
  items: SettlementRowDto[];
  meta: SettlementListMeta;
  filter_options: { organizers: FilterOption[]; events: FilterOption[] };
}

export interface ConfirmPayoutPayload {
  amount: number;
  referenceCode: string;
  transferredAt: string;
  documentUrl?: string | null;
  note?: string | null;
}

function toSettlementRow(dto: SettlementSummaryApiDto, context: Context): SettlementRowDto {
  const event = context.events.get(dto.eventId) ?? null;
  const organization = context.organizations.get(dto.orgId) ?? null;
  const milestoneFrom = event?.lastEndsAt ? Date.parse(event.lastEndsAt) : null;
  const milestoneAt = Date.parse(dto.calculatedAt ?? dto.createdAt);
  const milestone = milestoneFrom === null ? 0 : Math.max(0, Math.floor((milestoneAt - milestoneFrom) / DAY_MS));
  const payout = organization?.payout_account ?? null;
  return {
    id: dto.id,
    settlement_number: shortCode("STL", dto.id),
    event_id: dto.eventId,
    event_name: eventName(context, dto.eventId),
    organizer_id: dto.orgId,
    organizer_name: organizationName(context, dto.orgId),
    d_milestone: milestone,
    d_milestone_label: milestoneFrom === null ? "-" : `D+${milestone}`,
    payout_due_at: dto.payoutDueAt ?? dto.createdAt,
    gross_revenue: dto.grossAmount,
    net_revenue: dto.orgNetAmount,
    debt_amount: dto.debtAmount,
    status: dto.status,
    hold_reason: null,
    paid_amount: dto.paidAmount,
    payout_amount: dto.paidAmount + dto.remainingPayoutAmount,
    has_pending_bank_change: false,
    bank_account_info: payout
      ? { bank_name: payout.bank_name ?? "", account_number: payout.account_number, account_holder: payout.account_holder ?? "" }
      : undefined,
    created_at: dto.createdAt,
  };
}

const SETTLEMENT_STATUSES: readonly SettlementStatus[] = ["CALCULATED", "ON_HOLD", "APPROVED", "PARTIALLY_PAID", "PAID", "CANCELLED"];

function milestoneMatches(row: SettlementRowDto, filter: string): boolean {
  if (filter === "D3") return row.d_milestone <= 3;
  if (filter === "D7") return row.d_milestone > 3 && row.d_milestone <= 7;
  if (filter === "D15") return row.d_milestone > 7;
  return true;
}

const SETTLEMENT_COMPARATORS: Record<SettlementSortKey, (a: SettlementRowDto, b: SettlementRowDto) => number> = {
  payoutDueAt: (a, b) => Date.parse(a.payout_due_at) - Date.parse(b.payout_due_at),
  dMilestone: (a, b) => a.d_milestone - b.d_milestone,
  netRevenue: (a, b) => a.net_revenue - b.net_revenue,
  debtAmount: (a, b) => a.debt_amount - b.debt_amount,
  eventName: (a, b) => a.event_name.localeCompare(b.event_name, "vi"),
  organizerName: (a, b) => a.organizer_name.localeCompare(b.organizer_name, "vi"),
};

/** Every settlement with its names, newest first. */
export async function loadSettlementRows(signal?: AbortSignal): Promise<SettlementRowDto[]> {
  const params = new URLSearchParams({ sortBy: "createdAt", sortDirection: "DESC" });
  const all = await readAll<SettlementSummaryApiDto>(API_PATHS.adminSettlements, params, signal);
  const context = await loadContext(all.map((dto) => dto.eventId), all.map((dto) => dto.orgId), signal);
  return all.map((dto) => toSettlementRow(dto, context));
}

/**
 * One page of the settlements queue with the count of every status tab.
 * @throws ApiError when Analytics fails
 */
export async function listAdminSettlements(query: SettlementListQuery, signal?: AbortSignal): Promise<SettlementListPayload> {
  const rows = await loadSettlementRows(signal);
  const nowMs = Date.now();
  const keyword = query.keyword?.trim() ?? "";
  const filtered = rows.filter((row) => {
    if (row.status !== query.status) return false;
    if (keyword && !(matchesSearchTerm(row.event_name, keyword) || matchesSearchTerm(row.settlement_number, keyword) || matchesSearchTerm(row.organizer_name, keyword))) return false;
    if (query.organizer && row.organizer_id !== query.organizer) return false;
    if (query.event && row.event_id !== query.event) return false;
    if (query.dMilestone && !milestoneMatches(row, query.dMilestone)) return false;
    if (query.nearPayoutDue && Date.parse(row.payout_due_at) - nowMs > NEAR_PAYOUT_MS) return false;
    return true;
  });
  const compare = SETTLEMENT_COMPARATORS[query.sort] ?? SETTLEMENT_COMPARATORS.payoutDueAt;
  filtered.sort((a, b) => (query.direction === "desc" ? -compare(a, b) : compare(a, b)));

  const counts = Object.fromEntries(SETTLEMENT_STATUSES.map((status) => [status, 0])) as Record<SettlementStatus, number>;
  let nearPayoutDue = 0;
  for (const row of rows) {
    counts[row.status] += 1;
    const open = row.status === "CALCULATED" || row.status === "ON_HOLD" || row.status === "APPROVED";
    if (open && Date.parse(row.payout_due_at) - nowMs <= NEAR_PAYOUT_MS) nearPayoutDue += 1;
  }
  const page = Math.max(1, query.page);
  const pageSize = Math.max(1, query.pageSize);
  const option = (id: string, name: string) => ({ id, name });
  const unique = (options: FilterOption[]) =>
    [...new Map(options.map((item) => [item.id, item])).values()].sort((a, b) => a.name.localeCompare(b.name, "vi"));
  return {
    items: filtered.slice((page - 1) * pageSize, page * pageSize),
    meta: { total: filtered.length, counts_by_status: counts, near_payout_due_count: nearPayoutDue },
    filter_options: {
      organizers: unique(rows.map((row) => option(row.organizer_id, row.organizer_name))),
      events: unique(rows.map((row) => option(row.event_id, row.event_name))),
    },
  };
}

function toPayout(dto: SettlementPayoutApiDto, organization: OrganizationDetailDto | null): SettlementPayoutRecordDto {
  const account = organization?.payout_account ?? null;
  return {
    id: dto.id,
    amount: dto.amount,
    recipient_account: {
      bank_name: account?.bank_name ?? dto.bankCode ?? "",
      account_number: account?.account_number ?? "",
      account_holder: dto.bankAccountHolder ?? account?.account_holder ?? "",
    },
    reference_code: dto.bankTransRef,
    transferred_at: dto.paidAt,
    created_by: actor(dto.recordedBy) ?? { account_id: "", name: "" },
    document_url: null,
    note: dto.note,
  };
}

/**
 * One settlement with its ledger, payouts, holds and notes.
 * @returns null when Analytics has no such settlement
 * @throws ApiError when Analytics fails for another reason
 */
export async function getAdminSettlement(id: string, signal?: AbortSignal): Promise<SettlementDetailDto | null> {
  let dto: SettlementDetailApiDto;
  try {
    dto = (await apiRequest<SettlementDetailApiDto>(`${API_PATHS.adminSettlements}/${encodeURIComponent(id)}`, { signal })).data;
  } catch (error) {
    if (isApiError(error) && error.status === 404) return null;
    throw error;
  }
  const context = await loadContext([dto.eventId], [dto.orgId], signal);
  const row = toSettlementRow(dto, context);
  const event = context.events.get(dto.eventId) ?? null;
  const organization = context.organizations.get(dto.orgId) ?? null;
  const activeHolds = dto.holds.filter((hold) => hold.status === "ACTIVE");
  const latestHold = activeHolds.at(-1) ?? null;
  const bankHold = activeHolds.find((hold) => hold.reasonType === "BANK_ACCOUNT_CHANGE") ?? null;
  const latestNote = [...dto.notes].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0] ?? null;

  // Analytics nets the refund shares inside receivable and liability; the rest of the balance is
  // what the organizer keeps from refunded tickets.
  const listed =
    dto.grossAmount - dto.organizerDiscountAmount + dto.platformSubsidyAmount - dto.platformFeeAmount -
    dto.gatewayFeeAmount - dto.refundedAmount - dto.debtAmount;
  const remainder = dto.orgNetAmount - listed;

  return {
    ...row,
    hold_reason: dto.onHoldReason ?? latestHold?.note ?? null,
    has_pending_bank_change: bankHold !== null,
    pending_bank_change_id: bankHold?.referenceId ?? null,
    ledger: {
      gross_revenue: dto.grossAmount,
      organizer_discount: dto.organizerDiscountAmount,
      platform_discount_subsidy: dto.platformSubsidyAmount,
      platform_fee: dto.platformFeeAmount,
      platform_fee_percent: event?.feeRateBp != null ? event.feeRateBp / 100 : undefined,
      payment_gateway_fee: dto.gatewayFeeAmount,
      refund_amount_to_buyers: dto.refundedAmount,
      organizer_refund_share: Math.max(remainder, 0),
      event_cancellation_debt: dto.debtAmount,
      adjustments: Math.min(remainder, 0),
      adjustment_reason: null,
      net_revenue: dto.orgNetAmount,
    },
    // Analytics settles per session, not per ticket class.
    ticket_classes: [],
    payouts: dto.payouts.map((payout) => toPayout(payout, organization)),
    accountant_notes: latestNote?.content ?? null,
    accountant_notes_updated_at: latestNote?.createdAt ?? null,
    accountant_notes_updated_by: actor(latestNote?.authorId ?? null),
    held_at: latestHold?.createdAt ?? null,
    held_by: actor(latestHold?.createdBy ?? null),
    approved_at: dto.approvedAt,
    approved_by: actor(dto.approvedBy),
  };
}

async function statusOf(id: string): Promise<{ status: SettlementStatus }> {
  const { data } = await apiRequest<SettlementDetailApiDto>(`${API_PATHS.adminSettlements}/${encodeURIComponent(id)}`);
  return { status: data.status };
}

/** Locks the figures of a calculated settlement. */
export async function approveAdminSettlement(id: string): Promise<{ status: SettlementStatus }> {
  const { data } = await apiRequest<SettlementDetailApiDto>(`${API_PATHS.adminSettlements}/${encodeURIComponent(id)}/approve`, { method: "POST" });
  return { status: data.status };
}

/** Puts the payout on hold for a manual review, with the admin's reason as the hold note. */
export async function holdAdminSettlement(id: string, reason: string): Promise<{ status: SettlementStatus }> {
  await apiRequest<SettlementHoldApiDto>(`${API_PATHS.adminSettlements}/${encodeURIComponent(id)}/holds`, {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ reasonType: "MANUAL_REVIEW", note: reason.trim() || null }),
  });
  return statusOf(id);
}

/**
 * Releases the holds an admin placed (manual review, dispute, bank change). Holds of a refund
 * request stay: Catalog's decision on that request releases them.
 */
export async function releaseAdminSettlementHold(id: string): Promise<{ status: SettlementStatus }> {
  const { data } = await apiRequest<SettlementDetailApiDto>(`${API_PATHS.adminSettlements}/${encodeURIComponent(id)}`);
  const releasable = data.holds.filter((hold) => hold.status === "ACTIVE" && hold.reasonType !== "REFUND_REQUEST");
  for (const hold of releasable) {
    await apiRequest<SettlementHoldApiDto>(
      `${API_PATHS.adminSettlements}/${encodeURIComponent(id)}/holds/${encodeURIComponent(hold.id)}`,
      { method: "DELETE" },
    );
  }
  return statusOf(id);
}

/** Records one bank transfer to the organizer. */
export async function confirmAdminSettlementPayout(
  id: string,
  payload: ConfirmPayoutPayload,
): Promise<{ status: SettlementStatus; payout: SettlementPayoutRecordDto }> {
  const { data: settlement } = await apiRequest<SettlementDetailApiDto>(`${API_PATHS.adminSettlements}/${encodeURIComponent(id)}`);
  const organization = await fetchOrganization(settlement.orgId).catch(() => null);
  const account = organization?.payout_account ?? null;
  const { data } = await apiRequest<SettlementPayoutApiDto>(`${API_PATHS.adminSettlements}/${encodeURIComponent(id)}/payouts`, {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({
      amount: payload.amount,
      bankTransRef: payload.referenceCode.trim(),
      bankCode: null,
      bankAccountHolder: account?.account_holder ?? null,
      paidAt: new Date(payload.transferredAt).toISOString(),
      note: payload.note?.trim() || null,
    }),
  });
  return { ...(await statusOf(id)), payout: toPayout(data, organization) };
}

/** Analytics keeps notes as a log; saving adds the new text as the latest note. */
export async function addAdminSettlementNote(id: string, notes: string): Promise<{ accountant_notes: string }> {
  const { data } = await apiRequest<SettlementNoteApiDto>(`${API_PATHS.adminSettlements}/${encodeURIComponent(id)}/notes`, {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ content: notes.trim() }),
  });
  return { accountant_notes: data.content };
}

// ---------------------------------------------------------------------------
// Debts
// ---------------------------------------------------------------------------

export interface DebtListQuery {
  status: DebtStatus;
  keyword?: string;
  reason?: string | null;
  reasonType?: DebtReasonType | null;
  organizer?: string | null;
  sort?: DebtSortKey;
  direction?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface DebtListPayload {
  items: DebtRowDto[];
  meta: DebtListMeta;
  filter_options: { organizers: FilterOption[] };
}

export interface RecordDebtPaymentPayload {
  amount: number;
  reference_code: string;
  paid_at?: string;
  note?: string | null;
  document_url?: string | null;
  /** Transfer receipt; Analytics requires one for every payment an admin records. */
  proof?: File | null;
}

const REASON_FROM_API: Record<string, { type: DebtReasonType; detail: string }> = {
  EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION: { type: "EVENT_CANCELLATION", detail: "Đền bù phí cổng thanh toán do hủy sự kiện" },
  BUYER_CANCELLATION_FEE_SHORTFALL: { type: "OTHER", detail: "Phí hủy vé của người mua không đủ bù phí cổng" },
};

function debtStatus(dto: DebtSummaryApiDto): DebtStatus {
  if (dto.status === "PAID") return "PAID";
  return dto.verifiedAmount > 0 ? "PARTIALLY_PAID" : "UNPAID";
}

function toDebtRow(dto: DebtSummaryApiDto, context: Context): DebtRowDto {
  const reason = REASON_FROM_API[dto.reason] ?? { type: "OTHER" as const, detail: dto.reason };
  return {
    id: dto.id,
    debt_code: shortCode("DEBT", dto.id),
    organizer_id: dto.orgId,
    organizer_name: organizationName(context, dto.orgId),
    event_id: dto.eventId,
    event_name: eventName(context, dto.eventId),
    settlement_id: dto.settlementId,
    settlement_number: dto.settlementId ? shortCode("STL", dto.settlementId) : null,
    reason_type: reason.type,
    reason_detail: reason.detail,
    amount: dto.amount,
    original_amount: dto.amount,
    paid_amount: dto.verifiedAmount,
    remaining_amount: dto.remainingAmount,
    status: debtStatus(dto),
    incurred_at: dto.createdAt,
    created_at: dto.createdAt,
  };
}

const DEBT_COMPARATORS: Record<DebtSortKey, (a: DebtRowDto, b: DebtRowDto) => number> = {
  createdAt: (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at),
  incurredAt: (a, b) => Date.parse(a.incurred_at) - Date.parse(b.incurred_at),
  amount: (a, b) => a.amount - b.amount,
  paidAmount: (a, b) => a.paid_amount - b.paid_amount,
  remainingAmount: (a, b) => a.remaining_amount - b.remaining_amount,
  organizerName: (a, b) => a.organizer_name.localeCompare(b.organizer_name, "vi"),
  eventName: (a, b) => a.event_name.localeCompare(b.event_name, "vi"),
};

/**
 * One page of the debts queue with the count of every status tab and the amount still owed under
 * the current filters.
 * @throws ApiError when Analytics fails
 */
export async function listAdminDebts(query: DebtListQuery, signal?: AbortSignal): Promise<DebtListPayload> {
  const params = new URLSearchParams({ sortBy: "createdAt", sortDirection: "DESC" });
  const all = await readAll<DebtSummaryApiDto>(API_PATHS.adminDebts, params, signal);
  const context = await loadContext(all.map((dto) => dto.eventId), all.map((dto) => dto.orgId), signal);
  const rows = all.map((dto) => toDebtRow(dto, context));

  const keyword = query.keyword?.trim() ?? "";
  const reason = query.reason || query.reasonType || null;
  const matching = rows.filter((row) => {
    if (reason && reason !== "ALL" && row.reason_type !== reason) return false;
    if (query.organizer && query.organizer !== "ALL" && row.organizer_id !== query.organizer) return false;
    if (keyword) {
      const fields = [row.debt_code, row.organizer_name, row.event_name, row.reason_detail ?? "", row.settlement_number ?? ""];
      if (!fields.some((field) => matchesSearchTerm(field, keyword))) return false;
    }
    return true;
  });
  const counts: Record<DebtStatus, number> = { UNPAID: 0, PARTIALLY_PAID: 0, PAID: 0, CANCELLED: 0 };
  for (const row of matching) counts[row.status] += 1;
  const uncollected = matching
    .filter((row) => row.status === "UNPAID" || row.status === "PARTIALLY_PAID")
    .reduce((total, row) => total + row.remaining_amount, 0);

  const compare = DEBT_COMPARATORS[query.sort ?? "incurredAt"] ?? DEBT_COMPARATORS.incurredAt;
  const factor = (query.direction ?? "desc") === "asc" ? 1 : -1;
  const statusRows = matching.filter((row) => row.status === query.status).sort((a, b) => compare(a, b) * factor);
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.max(1, query.pageSize ?? 25);
  const start = (page - 1) * pageSize;
  const organizers = [...new Map(rows.map((row) => [row.organizer_id, { id: row.organizer_id, name: row.organizer_name }])).values()]
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));
  return {
    items: statusRows.slice(start, start + pageSize),
    meta: {
      total: statusRows.length,
      page,
      page_size: pageSize,
      has_next: start + pageSize < statusRows.length,
      counts_by_status: counts,
      total_uncollected_amount: uncollected,
    },
    filter_options: { organizers },
  };
}

function toDebtPayment(dto: DebtPaymentApiDto, index: number): DebtPaymentRecordDto {
  return {
    id: dto.id,
    debt_id: dto.debtId,
    installment_no: index + 1,
    amount: dto.amount,
    reference_code: dto.bankTransRef,
    paid_at: dto.paidAt,
    transferred_at: dto.paidAt,
    recorded_by: actor(dto.verifiedBy ?? dto.submittedBy) ?? { account_id: "", name: "" },
    note: dto.status === "PENDING_VERIFICATION" ? [dto.note, "Chờ xác minh"].filter(Boolean).join(" · ") : dto.note,
    document_url: dto.proofUrl,
    created_at: dto.recordedAt,
  };
}

/**
 * One debt with its payments, oldest first. Rejected transfers are left out: they never reduced the debt.
 * @returns null when Analytics has no such debt
 */
export async function getAdminDebt(id: string, signal?: AbortSignal): Promise<DebtDetailDto | null> {
  let dto: DebtDetailApiDto;
  try {
    dto = (await apiRequest<DebtDetailApiDto>(`${API_PATHS.adminDebts}/${encodeURIComponent(id)}`, { signal })).data;
  } catch (error) {
    if (isApiError(error) && error.status === 404) return null;
    throw error;
  }
  const context = await loadContext([dto.eventId], [dto.orgId], signal);
  const payments = dto.payments
    .filter((payment) => payment.status !== "REJECTED")
    .sort((a, b) => Date.parse(a.paidAt) - Date.parse(b.paidAt))
    .map(toDebtPayment);
  return { ...toDebtRow(dto, context), payments, cancellation_note: dto.note };
}

/**
 * Records a transfer the organizer made, with its receipt (multipart, field `proof`).
 * @throws Error when no receipt is attached; ApiError when Analytics refuses the payment
 */
export async function recordAdminDebtPayment(id: string, payload: RecordDebtPaymentPayload): Promise<DebtDetailDto> {
  if (!payload.proof) throw new Error("Cần đính kèm chứng từ chuyển khoản.");
  const form = new FormData();
  form.set("amount", String(payload.amount));
  form.set("bankTransRef", payload.reference_code.trim());
  form.set("paidAt", new Date(payload.paid_at ?? Date.now()).toISOString());
  if (payload.note?.trim()) form.set("note", payload.note.trim());
  form.set("proof", payload.proof);
  await apiRequest<DebtPaymentApiDto>(`${API_PATHS.adminDebts}/${encodeURIComponent(id)}/payments`, { method: "POST", body: form });
  const detail = await getAdminDebt(id);
  if (!detail) throw new Error("Không tìm thấy khoản công nợ.");
  return detail;
}
