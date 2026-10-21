import { API_PATHS, IS_MOCK_API } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import {
  mockDecideApplication,
  mockGetAuditLog,
  mockGetOrganizerApplication,
  mockGetSystemParameters,
  mockListOrganizerApplications,
  mockOpenDocuments,
  type ApplicationDecision,
  type ApplicationListQuery,
  type AssigneeFilter,
} from "@/mocks/admin-review.mock";
import { withMockLatency } from "@/mocks/mock-utils";
import type {
  AuditEntryDto,
  DocumentPageDto,
  OrganizerApplicationListMeta,
  OrganizerApplicationDetailDto,
  OrganizerApplicationRowDto,
  SystemParameters,
  SystemParametersDto,
} from "@/types/admin";

export type { ApplicationDecision, ApplicationListQuery, AssigneeFilter };

/**
 * System parameters used by the admin UI (SLA length, "due soon" threshold).
 * @throws ApiError when the call failed
 */
export async function fetchSystemParameters(signal?: AbortSignal): Promise<SystemParameters> {
  const response = IS_MOCK_API
    ? await withMockLatency(mockGetSystemParameters, signal)
    : await apiRequest<SystemParametersDto>(API_PATHS.adminSystemParameters, { signal });
  return {
    applicationSlaBusinessDays: response.data.organizer_application_sla_business_days,
    slaDueSoonHours: response.data.sla_due_soon_hours,
  };
}

const SORT_PARAM: Record<ApplicationListQuery["sort"], string> = {
  slaDueAt: "sla_due_at",
  submittedAt: "submitted_at",
  legalName: "legal_name",
};

/**
 * One page of the organizer application queue with the tab counts.
 * @throws ApiError when the call failed
 */
export async function fetchOrganizerApplications(query: ApplicationListQuery, signal?: AbortSignal) {
  if (IS_MOCK_API) return withMockLatency(() => mockListOrganizerApplications(query), signal);
  const params = new URLSearchParams({
    status: query.status,
    sort: `${query.direction === "desc" ? "-" : ""}${SORT_PARAM[query.sort]}`,
    page: String(query.page),
    page_size: String(query.pageSize),
  });
  if (query.keyword) params.set("q", query.keyword);
  if (query.type) params.set("type", query.type);
  if (query.fromDate) params.set("from", query.fromDate);
  if (query.toDate) params.set("to", query.toDate);
  if (query.assignee && query.assignee !== "all") params.set("assignee", query.assignee);
  return apiRequest<OrganizerApplicationRowDto[], OrganizerApplicationListMeta>(
    `${API_PATHS.adminOrganizerApplications}?${params}`,
    { signal },
  );
}

/** @throws ApiError when the call failed */
export async function fetchOrganizerApplication(id: string, signal?: AbortSignal): Promise<OrganizerApplicationDetailDto | null> {
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetOrganizerApplication(id), signal)
    : await apiRequest<OrganizerApplicationDetailDto | null>(
        `${API_PATHS.adminOrganizerApplications}/${encodeURIComponent(id)}`,
        { signal },
      );
  return response.data;
}

/** Audit log of one record, newest first. @throws ApiError when the call failed */
export async function fetchAuditLog(recordId: string, signal?: AbortSignal): Promise<AuditEntryDto[]> {
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetAuditLog(recordId), signal)
    : await apiRequest<AuditEntryDto[]>(
        `${API_PATHS.adminAuditLogs}?${new URLSearchParams({ record_id: recordId })}`,
        { signal },
      );
  return response.data;
}

/**
 * Opens the documents of a record. The gateway records each opening in the audit log and
 * returns short-lived URLs, so documents are never loaded before the admin asks.
 * @throws ApiError when the call failed
 */
export async function openRecordDocuments(recordId: string): Promise<DocumentPageDto[]> {
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockOpenDocuments(recordId))
    : await apiRequest<DocumentPageDto[]>(API_PATHS.adminDocumentViews, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ record_id: recordId }),
      });
  return response.data;
}

const DECISION_PATH: Record<ApplicationDecision["kind"], string> = {
  claim: "claim",
  release: "release",
  approve: "approve",
  requestInfo: "supplement-requests",
  reject: "rejections",
};

/**
 * Records one decision on an organizer application.
 * @throws ApiError when the gateway refuses it (e.g. claimed by someone else) or the call failed
 */
export async function decideOrganizerApplication(id: string, decision: ApplicationDecision): Promise<void> {
  if (IS_MOCK_API) {
    await withMockLatency(() => mockDecideApplication(id, decision));
    return;
  }
  await apiRequest<null>(
    `${API_PATHS.adminOrganizerApplications}/${encodeURIComponent(id)}/${DECISION_PATH[decision.kind]}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(decision),
    },
  );
}
