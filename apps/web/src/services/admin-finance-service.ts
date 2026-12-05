import { API_PATHS } from "@/config/api";
import {
  toDebtDetail,
  toDebtListData,
  toDebtPaymentForm,
  toDebtQuery,
  toRejectBody,
} from "@/lib/admin/debts-map";
import {
  activeHoldId,
  toHoldBody,
  toNoteBody,
  toPayoutBody,
  toSettlementDetail,
  toSettlementExportBody,
  toSettlementListData,
  toSettlementQuery,
} from "@/lib/admin/settlements-map";
import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import { readContract } from "@/lib/api/contract";
import type { SpringPageDto } from "@/lib/api/types";
import { identityDataRequest } from "@/lib/identity/client";
import { fetchAccountNames, fetchOrganizationsById } from "@/services/admin-directory-service";
import type { AdminLegalChangeSummaryDto } from "@/types/admin";
import type {
  AdminOrganizationSummaryApiDto,
  ConfirmPayoutPayload,
  DebtDetailDto,
  DebtListMeta,
  DebtListQuery,
  DebtRowDto,
  RecordDebtPaymentPayload,
  SettlementDetailDto,
  SettlementListMeta,
  SettlementListQuery,
  SettlementRowDto,
  SettlementStatus,
} from "@/types/admin";
import {
  debtDetailApiSchema,
  debtPageApiSchema,
  settlementDetailApiSchema,
  settlementExportApiSchema,
  settlementHoldApiSchema,
  settlementPageApiSchema,
  type SettlementDetailApi,
} from "@/types/admin-api";

const settlementPath = (id: string) => `${API_PATHS.adminSettlements}/${encodeURIComponent(id)}`;
const debtPath = (id: string) => `${API_PATHS.adminDebts}/${encodeURIComponent(id)}`;

async function loadSettlementApi(id: string, signal?: AbortSignal): Promise<SettlementDetailApi> {
  const response = await apiRequest<unknown>(settlementPath(id), { signal });
  return readContract(settlementDetailApiSchema, response.data, "settlement");
}

const SETTLEMENT_TABS: readonly SettlementStatus[] = ["CALCULATED", "ON_HOLD", "APPROVED", "PARTIALLY_PAID", "PAID", "CANCELLED"];
const DEBT_TABS = ["UNPAID", "PAID"] as const;
const TOTAL_PAGE_SIZE = 100;
/** Open states of a legal or payout change request in Identity. */
const OPEN_CHANGE_STATUSES = ["PENDING", "REVIEWING", "NEED_INFO"];
const BANK_FIELDS = ["bankCode", "bankName", "bankAccountNo", "bankAccountHolder"];

export async function loadSettlementPage(query: SettlementListQuery, signal?: AbortSignal) {
  const response = await apiRequest<unknown>(`${API_PATHS.adminSettlements}?${toSettlementQuery(query)}`, { signal });
  return readContract(settlementPageApiSchema, response.data, "settlements");
}

export interface AdminFinanceFilterOption {
  id: string;
  name: string;
}

export interface AdminFinanceFilterOptions {
  organizers: AdminFinanceFilterOption[];
  events: AdminFinanceFilterOption[];
}

async function fetchAdminOrganizationPage(
  page: number,
  signal?: AbortSignal,
): Promise<SpringPageDto<AdminOrganizationSummaryApiDto>> {
  return identityDataRequest<SpringPageDto<AdminOrganizationSummaryApiDto>>(
    `${API_PATHS.adminOrganizations}?page=${page}&size=100`,
    { signal },
  );
}

async function fetchAllAdminOrganizations(
  signal?: AbortSignal,
): Promise<AdminOrganizationSummaryApiDto[]> {
  const first = await fetchAdminOrganizationPage(0, signal);
  if (first.totalPages <= 1) return first.content;

  const content = [...first.content];
  for (let page = 1; page < first.totalPages; page += 1) {
    content.push(...(await fetchAdminOrganizationPage(page, signal)).content);
  }
  return content;
}

async function fetchAdminEventPage(
  page: number,
  signal?: AbortSignal,
): Promise<SpringPageDto<{ id: string; slug: string; name?: { vi?: string | null; en?: string | null } }>> {
  const response = await apiRequest<
    SpringPageDto<{ id: string; slug: string; name?: { vi?: string | null; en?: string | null } }>
  >(`${API_PATHS.adminEvents}?page=${page}&size=100`, { method: "GET", signal });
  return response.data;
}

export async function loadAdminOrganizerOptions(
  signal?: AbortSignal,
): Promise<AdminFinanceFilterOption[]> {
  const organizations = await fetchAllAdminOrganizations(signal);
  return organizations.map((org) => ({
    id: org.id,
    name: org.displayName || org.legalName || org.id,
  }));
}

export async function loadAdminEventOptions(
  signal?: AbortSignal,
): Promise<AdminFinanceFilterOption[]> {
  const first = await fetchAdminEventPage(0, signal);
  const rest =
    first.totalPages > 1
      ? await Promise.all(
          Array.from({ length: first.totalPages - 1 }, (_, index) =>
            fetchAdminEventPage(index + 1, signal),
          ),
        )
      : [];
  const all = [...first.content, ...rest.flatMap((page) => page.content)];
  return all.map((event) => ({
    id: event.id,
    name: event.name?.vi || event.name?.en || event.slug || event.id,
  }));
}

export async function loadAdminFinanceFilterOptions(
  signal?: AbortSignal,
): Promise<AdminFinanceFilterOptions> {
  const [organizers, events] = await Promise.all([
    loadAdminOrganizerOptions(signal),
    loadAdminEventOptions(signal),
  ]);
  return { organizers, events };
}

export async function loadAdminSettlements(
  query: SettlementListQuery,
  signal?: AbortSignal,
): Promise<{ items: SettlementRowDto[]; meta: SettlementListMeta }> {
  // Analytics has no count endpoint, so every other tab asks for a one-row page and reads its total.
  const [page, nearDue, counts] = await Promise.all([
    loadSettlementPage(query, signal),
    // Across every status, so the figure does not change with the open tab.
    loadSettlementPage({ ...query, status: "" as SettlementStatus, nearPayoutDue: true, page: 1, pageSize: 1 }, signal),
    Promise.all(
      SETTLEMENT_TABS.map(async (status) => [status, (await loadSettlementPage({ ...query, status, page: 1, pageSize: 1 }, signal)).totalElements] as const),
    ),
  ]);
  const data = toSettlementListData(page, query);
  return {
    ...data,
    meta: { ...data.meta, near_payout_due_count: nearDue.totalElements, counts_by_status: Object.fromEntries(counts) as SettlementListMeta["counts_by_status"] },
  };
}

/** Payout account Identity holds for the organization, and whether a change to it is still undecided. */
async function loadPayoutContext(organizationId: string, signal?: AbortSignal) {
  const [organizations, pending] = await Promise.all([
    fetchOrganizationsById([organizationId]),
    Promise.all(
      OPEN_CHANGE_STATUSES.map((status) =>
        identityDataRequest<SpringPageDto<AdminLegalChangeSummaryDto>>(`${API_PATHS.adminLegalChanges}?status=${status}&page=0&size=100`, { signal }),
      ),
    ).then(
      (pages) => ({
        failed: false,
        change: pages.flatMap((page) => page.content).find((item) => item.organizationId === organizationId && item.changedFields.some((field) => BANK_FIELDS.includes(field))),
      }),
      () => ({ failed: true, change: undefined }),
    ),
  ]);
  return { account: organizations.get(organizationId)?.payout_account ?? null, ...pending };
}

export async function loadAdminSettlement(
  id: string,
  signal?: AbortSignal,
): Promise<SettlementDetailDto> {
  const detail = toSettlementDetail(await loadSettlementApi(id, signal));
  const [names, payout] = await Promise.all([
    fetchAccountNames([
      detail.held_by?.account_id,
      detail.approved_by?.account_id,
      detail.accountant_notes_updated_by?.account_id,
      ...detail.payouts.map((item) => item.created_by.account_id),
    ]),
    loadPayoutContext(detail.organizer_id, signal),
  ]);
  const named = <T extends { account_id: string; name: string }>(actor: T): T => ({ ...actor, name: names.get(actor.account_id) ?? actor.name });
  return {
    ...detail,
    held_by: detail.held_by && named(detail.held_by),
    approved_by: detail.approved_by && named(detail.approved_by),
    accountant_notes_updated_by: detail.accountant_notes_updated_by && named(detail.accountant_notes_updated_by),
    payouts: detail.payouts.map((item) => ({ ...item, created_by: named(item.created_by) })),
    bank_account_info: payout.account
      ? { bank_name: payout.account.bank_name ?? "-", account_number: payout.account.account_number ?? "-", account_holder: payout.account.account_holder ?? "-" }
      : undefined,
    has_pending_bank_change: Boolean(payout.change),
    pending_bank_change_id: payout.change?.id ?? null,
    bank_change_check_failed: payout.failed,
  };
}

export async function approveAdminSettlement(id: string): Promise<SettlementStatus> {
  const response = await apiRequest<unknown>(`${settlementPath(id)}/approve`, { method: "POST" });
  const detail = readContract(settlementDetailApiSchema, response.data, "settlement-approve");
  return detail.status;
}

export async function holdAdminSettlement(id: string, reason: string): Promise<void> {
  const response = await apiRequest<unknown>(`${settlementPath(id)}/holds`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: toHoldBody(reason),
  });
  readContract(settlementHoldApiSchema, response.data, "settlement-hold");
}

export async function releaseAdminSettlementHold(id: string, note?: string): Promise<void> {
  const detail = await loadSettlementApi(id);
  const holdId = activeHoldId(detail);
  if (!holdId) {
    throw new ApiError(
      API_ERROR_CODES.settlementHoldNotFound,
      "The settlement has no active hold",
      404,
    );
  }
  const response = await apiRequest<unknown>(
    `${settlementPath(id)}/holds/${encodeURIComponent(holdId)}`,
    { method: "DELETE" },
  );
  readContract(settlementHoldApiSchema, response.data, "settlement-hold-release");
  if (note?.trim()) await addAdminSettlementNote(id, note.trim());
}

export async function recordAdminSettlementPayout(
  id: string,
  payload: ConfirmPayoutPayload,
): Promise<string | null> {
  const response = await apiRequest<unknown>(`${settlementPath(id)}/payouts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: toPayoutBody(payload),
  });
  const data = response.data as { id?: string } | null;
  return data?.id ?? null;
}

export async function addAdminSettlementNote(id: string, content: string): Promise<string> {
  const response = await apiRequest<unknown>(`${settlementPath(id)}/notes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: toNoteBody(content),
  });
  return (response.data as { content?: string } | null)?.content ?? content;
}

export async function createAdminSettlementExport(filters: {
  status?: SettlementStatus | null;
  organizer?: string | null;
  event?: string | null;
  keyword?: string | null;
}): Promise<{ fileName: string; downloadUrl: string; rowCount: number }> {
  const response = await apiRequest<unknown>(API_PATHS.adminSettlementExports, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: toSettlementExportBody(filters),
  });
  const job = readContract(settlementExportApiSchema, response.data, "settlement-export");
  if (job.status !== "COMPLETED" || !job.downloadUrl) {
    throw new ApiError(
      API_ERROR_CODES.settlementExportUnavailable,
      "The settlement export is not ready",
      503,
    );
  }
  return {
    fileName: job.fileName ?? "settlements.csv",
    downloadUrl: job.downloadUrl,
    rowCount: job.rowCount,
  };
}

export async function loadDebtPage(query: DebtListQuery, signal?: AbortSignal) {
  const response = await apiRequest<unknown>(`${API_PATHS.adminDebts}?${toDebtQuery(query)}`, { signal });
  return readContract(debtPageApiSchema, response.data, "debts");
}

/** What is still owed under the filters, across every page of unpaid debts. */
async function loadUncollectedTotal(query: DebtListQuery, signal?: AbortSignal): Promise<number> {
  let total = 0;
  for (let page = 1, pages = 1; page <= pages; page += 1) {
    const data = await loadDebtPage({ ...query, status: "UNPAID", page, pageSize: TOTAL_PAGE_SIZE }, signal);
    total += data.content.reduce((sum, row) => sum + row.remainingAmount, 0);
    pages = data.totalPages;
  }
  return total;
}

export async function loadAdminDebts(
  query: DebtListQuery,
  signal?: AbortSignal,
): Promise<{ items: DebtRowDto[]; meta: DebtListMeta }> {
  const [page, uncollected, counts] = await Promise.all([
    loadDebtPage(query, signal),
    loadUncollectedTotal(query, signal),
    Promise.all(DEBT_TABS.map(async (status) => [status, (await loadDebtPage({ ...query, status, page: 1, pageSize: 1 }, signal)).totalElements] as const)),
  ]);
  const data = toDebtListData(page, query);
  return {
    ...data,
    meta: { ...data.meta, total_uncollected_amount: uncollected, counts_by_status: { ...data.meta.counts_by_status, ...Object.fromEntries(counts) } },
  };
}

export async function loadAdminDebt(id: string, signal?: AbortSignal): Promise<DebtDetailDto> {
  const response = await apiRequest<unknown>(debtPath(id), { signal });
  const detail = toDebtDetail(readContract(debtDetailApiSchema, response.data, "debt"));
  const names = await fetchAccountNames(detail.payments.map((payment) => payment.recorded_by?.account_id));
  return {
    ...detail,
    payments: detail.payments.map((payment) =>
      payment.recorded_by ? { ...payment, recorded_by: { ...payment.recorded_by, name: names.get(payment.recorded_by.account_id) ?? payment.recorded_by.name } } : payment,
    ),
  };
}

export async function recordAdminDebtPayment(
  id: string,
  payload: RecordDebtPaymentPayload,
): Promise<void> {
  await apiRequest<unknown>(`${debtPath(id)}/payments`, {
    method: "POST",
    body: toDebtPaymentForm(payload),
  });
}

export async function verifyAdminDebtPayment(paymentId: string): Promise<void> {
  await apiRequest<unknown>(
    `${API_PATHS.adminDebtPayments}/${encodeURIComponent(paymentId)}/verify`,
    { method: "POST" },
  );
}

export async function rejectAdminDebtPayment(paymentId: string, reason: string): Promise<void> {
  await apiRequest<unknown>(
    `${API_PATHS.adminDebtPayments}/${encodeURIComponent(paymentId)}/rejections`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: toRejectBody(reason),
    },
  );
}
