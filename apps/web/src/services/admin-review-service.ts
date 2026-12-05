import { API_PATHS } from "@/config/api";
import { DEFAULT_SLA_DUE_SOON_HOURS } from "@/lib/admin/sla";
import { apiRequest } from "@/lib/api/client";
import { fetchAccountNames, fetchOrganizationsById } from "@/services/admin-directory-service";
import type { AdminEventModerationResponse, EventReviewRowDto } from "@/types/admin";
import type { ApiResponse, SpringPageDto } from "@/lib/api/types";
import { identityDataRequest } from "@/lib/identity/client";
import {
  decideAdminChangeRequest,
  fetchAdminChangeRequestReview,
  fetchAdminChangeRequestReviews,
  isChangeRequestId,
} from "@/services/admin-event-change-request-service";
import {
  decideEventSubmission,
  fetchEventSubmission,
  fetchEventSubmissions,
} from "@/services/admin-event-submission-service";
import { removeAdminEventContent } from "@/services/admin-catalog-content-service";
import type {
  ApplicationDecision,
  AssigneeFilter,
  CatalogSystemParametersResponseDto,
  EventReviewDetailDto,
  EventReviewListQuery,
  EventReviewSortKey,
  SystemParameters,
  UpdateCatalogSystemParametersRequestDto,
} from "@/types/admin";
import type { EventChangeRequestResponseDto } from "@/types/catalog";

interface ReviewSystemParameterGroupDto {
  group: string;
  values: {
    organizerApplicationSlaBusinessDays?: number;
  };
}

interface OperationsSystemParameterGroupDto {
  group: string;
  values: {
    eventReviewSlaBusinessDays?: number;
  };
}

export type {
  ApplicationDecision,
  AssigneeFilter,
  EventReviewListQuery,
  EventReviewSortKey,
};

export { pauseAdminEventSales, resumeAdminEventSales, removeAdminEventContent } from "@/services/admin-catalog-content-service";

/**
 * System parameters used by the admin UI (SLA length from Identity review group, "due soon" threshold).
 * @throws ApiError when the call failed
 */
export async function fetchSystemParameters(signal?: AbortSignal): Promise<SystemParameters> {
  const dto = await identityDataRequest<ReviewSystemParameterGroupDto>(
    `${API_PATHS.adminSystemParameters}/review`,
    { signal },
  );
  return {
    applicationSlaBusinessDays: dto.values.organizerApplicationSlaBusinessDays ?? 2,
    slaDueSoonHours: DEFAULT_SLA_DUE_SOON_HOURS,
  };
}

/**
 * Event review SLA (in business days) owned by Catalog in the `operations` system parameter group.
 * @throws ApiError when the call failed
 */
export async function fetchEventReviewSlaBusinessDays(signal?: AbortSignal): Promise<number> {
  const response = await apiRequest<OperationsSystemParameterGroupDto>(
    `${API_PATHS.adminSystemParameters}/operations`,
    { signal },
  );
  return response.data.values.eventReviewSlaBusinessDays ?? 2;
}

/**
 * Catalog system parameters the admin can change: reservation TTL, waiting room threshold and the
 * check-in window (API 30).
 * @throws ApiError when the call failed
 */
export async function fetchCatalogSystemParameters(signal?: AbortSignal): Promise<ApiResponse<CatalogSystemParametersResponseDto>> {
  return apiRequest<CatalogSystemParametersResponseDto>(API_PATHS.adminSystemParameters, { signal });
}

/**
 * Saves the catalog system parameters (API 30).
 * @throws ApiError when the call failed
 */
export async function updateCatalogSystemParameters(request: UpdateCatalogSystemParametersRequestDto): Promise<ApiResponse<CatalogSystemParametersResponseDto>> {
  return apiRequest<CatalogSystemParametersResponseDto>(API_PATHS.adminSystemParameters, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
}

/* ==========================================================================
   Event Reviews Services (TASK 07)
   ========================================================================== */

/**
 * One page of the event reviews queue with the tab counts (TASK 07).
 * A change request is a separate catalog resource, so its tab reads that queue instead.
 * @throws ApiError when the call failed
 */
export async function fetchEventReviews(query: EventReviewListQuery, signal?: AbortSignal) {
  const page = await (query.status === "CHANGE_SUBMITTED" ? fetchAdminChangeRequestReviews(query, signal) : fetchEventSubmissions(query, signal));
  return { ...page, data: await withNames(page.data) };
}

/**
 * Single event review row/detail for the quick-look drawer or review screen.
 * An ObjectId is a change request, an event id is a UUID.
 * @throws ApiError when the call failed
 */
export async function fetchEventReview(id: string, signal?: AbortSignal): Promise<EventReviewDetailDto | null> {
  const detail = await (isChangeRequestId(id) ? fetchAdminChangeRequestReview(id, signal) : fetchEventSubmission(id, signal));
  if (!detail) return null;
  const [[named], organizations] = await Promise.all([withNames([detail]), fetchOrganizationsById([detail.organizer_id])]);
  const status = organizations.get(detail.organizer_id)?.status;
  const reviewed: EventReviewDetailDto = { ...named, organizer_status: status && status !== "ACTIVE" ? "LOCKED" : "ACTIVE" };
  // Pause and removed content exist only on events that passed review.
  return reviewed.status === "APPROVED" ? { ...reviewed, ...(await fetchModerationState(id, signal)) } : reviewed;
}

/** Replaces organizer and handler ids with their names; a record Identity cannot read keeps its id. */
async function withNames<T extends EventReviewRowDto>(rows: T[]): Promise<T[]> {
  const [organizations, accounts] = await Promise.all([
    fetchOrganizationsById(rows.map((row) => row.organizer_id)),
    fetchAccountNames(rows.map((row) => row.assignee?.account_id)),
  ]);
  return rows.map((row) => ({
    ...row,
    organizer_name: organizations.get(row.organizer_id)?.display_name ?? row.organizer_name,
    assignee: row.assignee && { ...row.assignee, name: accounts.get(row.assignee.account_id) ?? row.assignee.name },
  }));
}

/** Sales pause and removed content of an approved event, as Catalog's admin record holds them. */
async function fetchModerationState(eventId: string, signal?: AbortSignal): Promise<Partial<EventReviewDetailDto>> {
  const { data } = await apiRequest<AdminEventModerationResponse>(`${API_PATHS.adminEvents}/${encodeURIComponent(eventId)}`, { signal });
  const removal = data.contentRemoval;
  if (!removal) return { is_sales_paused: data.salePaused };
  const names = await fetchAccountNames([removal.removedBy]);
  const violation = {
    is_removed: true,
    removed_at: removal.removedAt,
    removed_by: names.get(removal.removedBy) ?? removal.removedBy,
    reason: removal.reason,
  };
  return {
    is_sales_paused: data.salePaused,
    banner_violation: removal.removedFields.includes("bannerUrl") ? violation : undefined,
    description_violation: removal.removedFields.includes("description") ? violation : undefined,
  };
}

/**
 * Records a decision on an event review (claim, release, approve, reject).
 * @throws ApiError when the call failed
 */
export async function decideEventReview(id: string, decision: ApplicationDecision): Promise<void> {
  if (isChangeRequestId(id)) {
    await decideAdminChangeRequest(id, decision);
    return;
  }
  await decideEventSubmission(id, decision);
}

/**
 * Removes event banner due to violation (API 23).
 * @throws ApiError when the call failed
 */
export async function removeEventBanner(id: string, reason: string): Promise<void> {
  await removeAdminEventContent(id, ["bannerUrl"], reason);
}

/**
 * Removes event description due to violation (API 23).
 * @throws ApiError when the call failed
 */
export async function removeEventDescription(id: string, reason: string): Promise<void> {
  await removeAdminEventContent(id, ["description"], reason);
}

/* ==========================================================================
   Event Change Requests Services (API 14-18)
   ========================================================================== */

/**
 * One page of the change request queue (API 14).
 * @throws ApiError when the call failed
 */
export async function fetchAdminEventChangeRequests(
  query: {
    status?: string;
    assignedToMe?: boolean;
    eventId?: string;
    page?: number;
    size?: number;
  } = {},
  signal?: AbortSignal,
): Promise<ApiResponse<SpringPageDto<EventChangeRequestResponseDto>>> {
  const params = new URLSearchParams();
  if (query.status) params.set("status", query.status);
  if (query.assignedToMe != null) params.set("assignedToMe", String(query.assignedToMe));
  if (query.eventId) params.set("eventId", query.eventId);
  if (query.page != null) params.set("page", String(query.page));
  if (query.size != null) params.set("size", String(query.size));

  return apiRequest<SpringPageDto<EventChangeRequestResponseDto>>(
    `${API_PATHS.adminEventChangeRequests}?${params.toString()}`,
    { signal },
  );
}

/**
 * One change request with the diff the organizer submitted (API 15).
 * @throws ApiError when the call failed
 */
export async function fetchAdminEventChangeRequest(requestId: string, signal?: AbortSignal): Promise<ApiResponse<EventChangeRequestResponseDto>> {
  return apiRequest<EventChangeRequestResponseDto>(API_PATHS.adminEventChangeRequest(requestId), { signal });
}

/**
 * Admin takes the change request for review (API 16).
 * @throws ApiError when the request was already claimed
 */
export async function claimAdminEventChangeRequest(requestId: string): Promise<ApiResponse<EventChangeRequestResponseDto>> {
  return apiRequest<EventChangeRequestResponseDto>(`${API_PATHS.adminEventChangeRequest(requestId)}/claim`, { method: "POST" });
}

/**
 * Admin releases a claimed change request back to the queue (`POST /admin/event-change-requests/{id}/release`).
 * @throws ApiError when the request is not assigned to the current admin
 */
export async function releaseAdminEventChangeRequest(requestId: string): Promise<ApiResponse<EventChangeRequestResponseDto>> {
  return apiRequest<EventChangeRequestResponseDto>(`${API_PATHS.adminEventChangeRequest(requestId)}/release`, { method: "POST" });
}

/**
 * Admin accepts the change; the public event switches to the new version (API 17).
 * @throws ApiError when the request is no longer open
 */
export async function approveAdminEventChangeRequest(requestId: string, reviewNote?: string): Promise<ApiResponse<EventChangeRequestResponseDto>> {
  return apiRequest<EventChangeRequestResponseDto>(`${API_PATHS.adminEventChangeRequest(requestId)}/approve`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reviewNote: reviewNote?.trim() || "" }),
  });
}

/**
 * Admin rejects the change with a reason the organizer reads (API 18).
 * @throws ApiError when the request is no longer open
 */
export async function rejectAdminEventChangeRequest(requestId: string, reason: string): Promise<ApiResponse<EventChangeRequestResponseDto>> {
  return apiRequest<EventChangeRequestResponseDto>(`${API_PATHS.adminEventChangeRequest(requestId)}/reject`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason: reason.trim() }),
  });
}
