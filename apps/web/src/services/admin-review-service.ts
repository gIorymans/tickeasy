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
import {
  mockDecideLegalChange,
  mockGetLegalChange,
  mockListLegalChanges,
  mockOpenLegalChangeDocuments,
  type LegalChangeListQuery,
  type LegalChangeSortKey,
} from "@/mocks/admin-legal-changes.mock";
import {
  mockDecideEventReview,
  mockGetEventReview,
  mockListEventReviews,
  mockRemoveEventBanner,
  mockRemoveEventDescription,
  type EventReviewListQuery,
} from "@/mocks/admin-event-reviews.mock";
import { withMockLatency } from "@/mocks/mock-utils";
import type {
  AuditEntryDto,
  DocumentPageDto,
  EventReviewDetailDto,
  EventReviewListMeta,
  EventReviewRowDto,
  EventReviewSortKey,
  LegalChangeDetailDto,
  LegalChangeListMeta,
  LegalChangeRowDto,
  OrganizerApplicationDetailDto,
  OrganizerApplicationListMeta,
  OrganizerApplicationRowDto,
  SystemParameters,
  SystemParametersDto,
} from "@/types/admin";

export type {
  ApplicationDecision,
  ApplicationListQuery,
  AssigneeFilter,
  EventReviewListQuery,
  EventReviewSortKey,
  LegalChangeListQuery,
  LegalChangeSortKey,
};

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
  const isLegalChange = recordId.startsWith("lc-");
  const response = IS_MOCK_API
    ? await withMockLatency(() =>
        isLegalChange ? mockOpenLegalChangeDocuments(recordId) : mockOpenDocuments(recordId),
      )
    : await apiRequest<DocumentPageDto[]>(API_PATHS.adminDocumentViews, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ record_id: recordId, type: isLegalChange ? "LEGAL_CHANGE" : "ORGANIZER_APPLICATION" }),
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

/* ==========================================================================
   Legal & Payout Account Change Services (TASK 06)
   ========================================================================== */

const LEGAL_CHANGE_SORT_PARAM: Record<LegalChangeSortKey, string> = {
  slaDueAt: "sla_due_at",
  submittedAt: "submitted_at",
  legalName: "legal_name",
};

/**
 * One page of the legal change requests queue with the tab counts.
 * @throws ApiError when the call failed
 */
export async function fetchLegalChanges(query: LegalChangeListQuery, signal?: AbortSignal) {
  if (IS_MOCK_API) return withMockLatency(() => mockListLegalChanges(query), signal);
  const params = new URLSearchParams({
    status: query.status,
    sort: `${query.direction === "desc" ? "-" : ""}${LEGAL_CHANGE_SORT_PARAM[query.sort]}`,
    page: String(query.page),
    page_size: String(query.pageSize),
  });
  if (query.keyword) params.set("q", query.keyword);
  if (query.changeType) params.set("change_type", query.changeType);
  if (query.fromDate) params.set("from", query.fromDate);
  if (query.toDate) params.set("to", query.toDate);
  if (query.assignee && query.assignee !== "all") params.set("assignee", query.assignee);
  return apiRequest<LegalChangeRowDto[], LegalChangeListMeta>(
    `${API_PATHS.adminLegalChanges}?${params}`,
    { signal },
  );
}

/**
 * Single legal change request detail for the review screen.
 * @throws ApiError when the call failed
 */
export async function fetchLegalChange(id: string, signal?: AbortSignal): Promise<LegalChangeDetailDto | null> {
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetLegalChange(id), signal)
    : await apiRequest<LegalChangeDetailDto | null>(
        `${API_PATHS.adminLegalChanges}/${encodeURIComponent(id)}`,
        { signal },
      );
  return response.data;
}

/**
 * Opens documents associated with a legal change request, recording the action in audit log.
 * @throws ApiError when the call failed
 */
export async function openLegalChangeDocuments(recordId: string): Promise<DocumentPageDto[]> {
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockOpenLegalChangeDocuments(recordId))
    : await apiRequest<DocumentPageDto[]>(API_PATHS.adminDocumentViews, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ record_id: recordId, type: "LEGAL_CHANGE" }),
      });
  return response.data;
}

/**
 * Records a review decision on a legal change request (claim, release, approve, requestInfo, reject).
 * @throws ApiError when the call failed
 */
export async function decideLegalChange(id: string, decision: ApplicationDecision): Promise<void> {
  if (IS_MOCK_API) {
    await withMockLatency(() => mockDecideLegalChange(id, decision));
    return;
  }
  await apiRequest<null>(
    `${API_PATHS.adminLegalChanges}/${encodeURIComponent(id)}/${DECISION_PATH[decision.kind]}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(decision),
    },
  );
}

/* ==========================================================================
   Event Reviews Services (TASK 07)
   ========================================================================== */

const EVENT_REVIEW_SORT_PARAM: Record<EventReviewSortKey, string> = {
  nearestPerformanceAt: "nearest_performance_at",
  submittedAt: "submitted_at",
  eventName: "event_name",
  organizerName: "organizer_name",
};

/**
 * One page of the event reviews queue with the tab counts (TASK 07).
 * @throws ApiError when the call failed
 */
export async function fetchEventReviews(query: EventReviewListQuery, signal?: AbortSignal) {
  if (IS_MOCK_API) return withMockLatency(() => mockListEventReviews(query), signal);
  const params = new URLSearchParams({
    status: query.status,
    sort: `${query.direction === "desc" ? "-" : ""}${EVENT_REVIEW_SORT_PARAM[query.sort]}`,
    page: String(query.page),
    page_size: String(query.pageSize),
  });
  if (query.keyword) params.set("q", query.keyword);
  if (query.organizer) params.set("organizer", query.organizer);
  if (query.category) params.set("category", query.category);
  if (query.city) params.set("city", query.city);
  if (query.fromDate) params.set("from", query.fromDate);
  if (query.toDate) params.set("to", query.toDate);
  if (query.assignee && query.assignee !== "all") params.set("assignee", query.assignee);
  return apiRequest<EventReviewRowDto[], EventReviewListMeta>(
    `${API_PATHS.adminEventReviews}?${params}`,
    { signal },
  );
}

/**
 * Single event review row/detail for the quick-look drawer or review screen.
 * @throws ApiError when the call failed
 */
export async function fetchEventReview(id: string, signal?: AbortSignal): Promise<EventReviewDetailDto | null> {
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetEventReview(id), signal)
    : await apiRequest<EventReviewDetailDto | null>(
        `${API_PATHS.adminEventReviews}/${encodeURIComponent(id)}`,
        { signal },
      );
  return response.data;
}

/**
 * Records a decision on an event review (claim, release, approve, reject).
 * @throws ApiError when the call failed
 */
export async function decideEventReview(id: string, decision: ApplicationDecision): Promise<void> {
  if (IS_MOCK_API) {
    await withMockLatency(() => mockDecideEventReview(id, decision));
    return;
  }
  await apiRequest<null>(
    `${API_PATHS.adminEventReviews}/${encodeURIComponent(id)}/${DECISION_PATH[decision.kind]}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(decision),
    },
  );
}

/**
 * Removes event banner due to violation (TASK 09).
 * @throws ApiError when the call failed
 */
export async function removeEventBanner(id: string, reason: string): Promise<void> {
  if (IS_MOCK_API) {
    await withMockLatency(() => mockRemoveEventBanner(id, reason));
    return;
  }
  await apiRequest<null>(
    `${API_PATHS.adminEventReviews}/${encodeURIComponent(id)}/violations/banner`,
    {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    },
  );
}

/**
 * Removes event description due to violation (TASK 09).
 * @throws ApiError when the call failed
 */
export async function removeEventDescription(id: string, reason: string): Promise<void> {
  if (IS_MOCK_API) {
    await withMockLatency(() => mockRemoveEventDescription(id, reason));
    return;
  }
  await apiRequest<null>(
    `${API_PATHS.adminEventReviews}/${encodeURIComponent(id)}/violations/description`,
    {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    },
  );
}
