import { API_PATHS, IS_MOCK_API, isMockApiDomain } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import {
  mockGetSystemParameters,
  type ApplicationDecision,
  type AssigneeFilter,
} from "@/mocks/admin-review.mock";
import {
  mockDecideEventReview,
  mockGetEventReview,
  mockListEventReviews,
  mockRemoveEventBanner,
  mockRemoveEventDescription,
  type EventReviewListQuery,
} from "@/mocks/admin-event-reviews.mock";
import { withMockLatency } from "@/mocks/mock-utils";
import { decideEventSubmission, fetchEventSubmission, fetchEventSubmissions } from "@/services/admin-event-submission-service";
import type {
  EventReviewDetailDto,
  EventReviewSortKey,
  SystemParameters,
  SystemParametersDto,
} from "@/types/admin";

export type {
  ApplicationDecision,
  AssigneeFilter,
  EventReviewListQuery,
  EventReviewSortKey,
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

/* ==========================================================================
   Event Reviews Services (TASK 07)
   ========================================================================== */

/**
 * One page of the event reviews queue with the tab counts (TASK 07).
 * @throws ApiError when the call failed
 */
export async function fetchEventReviews(query: EventReviewListQuery, signal?: AbortSignal) {
  if (isMockApiDomain("admin-event-reviews")) return withMockLatency(() => mockListEventReviews(query), signal);
  return fetchEventSubmissions(query, signal);
}

/**
 * Single event review row/detail for the quick-look drawer or review screen.
 * @throws ApiError when the call failed
 */
export async function fetchEventReview(id: string, signal?: AbortSignal): Promise<EventReviewDetailDto | null> {
  const response = isMockApiDomain("admin-event-reviews")
    ? await withMockLatency(() => mockGetEventReview(id), signal)
    : { data: await fetchEventSubmission(id, signal), meta: {} };
  return response.data;
}

/**
 * Records a decision on an event review (claim, release, approve, reject).
 * @throws ApiError when the call failed
 */
export async function decideEventReview(id: string, decision: ApplicationDecision): Promise<void> {
  if (isMockApiDomain("admin-event-reviews")) {
    await withMockLatency(() => mockDecideEventReview(id, decision));
    return;
  }
  await decideEventSubmission(id, decision);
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
