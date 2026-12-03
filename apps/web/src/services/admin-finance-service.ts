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
import type { DebtListQuery, RecordDebtPaymentPayload } from "@/mocks/admin-debts.mock";
import type {
  AdminOrganizationSummaryApiDto,
  ConfirmPayoutPayload,
  DebtDetailDto,
  DebtListMeta,
  DebtRowDto,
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
  const response = await apiRequest<unknown>(
    `${API_PATHS.adminSettlements}?${toSettlementQuery(query)}`,
    { signal },
  );
  const page = readContract(settlementPageApiSchema, response.data, "settlements");
  return toSettlementListData(page, query);
}

export async function loadAdminSettlement(
  id: string,
  signal?: AbortSignal,
): Promise<SettlementDetailDto> {
  return toSettlementDetail(await loadSettlementApi(id, signal));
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

export async function loadAdminDebts(
  query: DebtListQuery,
  signal?: AbortSignal,
): Promise<{ items: DebtRowDto[]; meta: DebtListMeta }> {
  const response = await apiRequest<unknown>(`${API_PATHS.adminDebts}?${toDebtQuery(query)}`, {
    signal,
  });
  const page = readContract(debtPageApiSchema, response.data, "debts");
  return toDebtListData(page, query);
}

export async function loadAdminDebt(id: string, signal?: AbortSignal): Promise<DebtDetailDto> {
  const response = await apiRequest<unknown>(debtPath(id), { signal });
  return toDebtDetail(readContract(debtDetailApiSchema, response.data, "debt"));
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
