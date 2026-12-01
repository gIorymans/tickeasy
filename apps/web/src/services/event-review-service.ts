import { API_PATHS } from "@/config/api";
import { ApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import type { ApiResponse } from "@/lib/api/types";
import { getEventDraftIssues, type EventDraftValues } from "@/lib/organization/event-draft";
import { getPolicyIssues } from "@/lib/organization/event-policy";
import { getSessionIssues } from "@/lib/organization/event-sessions";
import { getTicketingIssues } from "@/lib/organization/event-ticketing";
import { draftFromOrgEvent, pendingEvent, writeReviewRecord } from "@/mocks/org-event-review.mock";
import { mockGetCurrentMembership, mockGetOrgEvent, mockGetOrgEvents } from "@/mocks/org-workspace.mock";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";
import { deleteOrgEvent, IS_ORG_EVENTS_MOCKED, loadOrgEventEditor, updateOrgEvent } from "@/services/org-event-service";
import { syncOrgEventTicketing } from "@/services/org-event-ticketing-service";
import type { EventSubmissionResponseDto } from "@/types/catalog";

/** Loads authorized draft/rejection metadata without fabricating fields missing from list fixtures. */
export async function loadEventEditor(eventId: string) {
  if (!IS_ORG_EVENTS_MOCKED) return { data: await loadOrgEventEditor(eventId), meta: {} };
  return withMockLatency(() => {
    const event = mockGetOrgEvent(eventId).data;
    return { data: { event, values: draftFromOrgEvent(event) }, meta: {} };
  });
}

function requireEditable(eventId: string) {
  // Check the previous session role before the membership read acknowledges any change.
  if (eventId === "new") mockGetOrgEvents();
  const event = eventId === "new" ? null : mockGetOrgEvent(eventId).data;
  const membership = mockGetCurrentMembership().data;
  if (!membership || !["ORG_MANAGER", "EVENT_MANAGER"].includes(membership.role_code)) throw new ApiError("ERR_FORBIDDEN", "No permission", 403);
  if (event && event.status !== "DRAFT" && event.status !== "REJECTED") throw new ApiError("CATALOG_EVENT_STATUS_NOT_EDITABLE", "Event is no longer a draft", 409);
  return { membership, event };
}

/**
 * Organizer sends the event for approval (API 1).
 * Transitions the event from DRAFT or REJECTED to PENDING_APPROVAL and increments its revision.
 * @throws ApiError when the catalog refused the submission
 */
export async function submitEventSubmission(eventId: string): Promise<ApiResponse<EventSubmissionResponseDto>> {
  return apiRequest<EventSubmissionResponseDto>(API_PATHS.eventSubmissions(eventId), { method: "POST" });
}

/**
 * Organizer withdraws a pending submission (API 2).
 * Reverts the event from PENDING_APPROVAL back to DRAFT and increments its revision.
 * @throws ApiError when the catalog refused the withdrawal
 */
export async function cancelEventSubmission(eventId: string): Promise<ApiResponse<EventSubmissionResponseDto>> {
  return apiRequest<EventSubmissionResponseDto>(API_PATHS.eventSubmissionsCurrent(eventId), { method: "DELETE" });
}

/**
 * Current submission of the event with the rejection reason, when the catalog has one (API 3).
 * @throws ApiError when the call failed
 */
export async function fetchCurrentEventSubmission(eventId: string, signal?: AbortSignal): Promise<EventSubmissionResponseDto> {
  const response = await apiRequest<EventSubmissionResponseDto>(API_PATHS.eventSubmissionsCurrent(eventId), { signal });
  return response.data;
}

/** Mock approval submission; authorization and all step validation are checked again at mutation time. */
export async function submitEventReview(eventId: string, id: string, values: EventDraftValues, cap: number): Promise<ApiResponse<{ id: string }>> {
  if (!IS_ORG_EVENTS_MOCKED) {
    // Translations are edited at review, after the steps that saved the content; save them first.
    await updateOrgEvent(eventId, values);
    await syncOrgEventTicketing(eventId, values.ticketing, () => undefined);
    // The catalog re-validates sessions, tickets and policies; the event already exists server-side after step 1.
    await submitEventSubmission(eventId);
    return { data: { id: eventId }, meta: {} };
  }
  return withMockLatency(() => {
    const { membership } = requireEditable(eventId);
    if (membership.organization.status === "SUSPENDED") throw new ApiError("CATALOG_ORGANIZATION_SUSPENDED", "Organization is suspended", 403);
    if (getEventDraftIssues(values).length || !values.sessions.length || values.sessions.some((session) => getSessionIssues(session).length) || getTicketingIssues(values.ticketing, values.venue.maxCapacity, values.saleStartAt, values.saleEndAt).length || getPolicyIssues(values, cap).length) throw new ApiError("ERR_VALIDATION", "Complete the event before submitting", 400);
    if (readMockCookie("tickeasy_mock_event_review") === "error") throw new ApiError("CATALOG_IDENTITY_UNAVAILABLE", "Review unavailable", 503);
    writeReviewRecord(pendingEvent(id, values), values, false, eventId === "new");
    return { data: { id }, meta: {} };
  });
}

/** Remove only an unapproved draft/rejection; published event lifecycle is outside this task. */
export async function removeEventReviewDraft(eventId: string): Promise<void> {
  if (!IS_ORG_EVENTS_MOCKED) {
    // A draft that never reached the server only exists in this browser.
    if (eventId !== "new") await deleteOrgEvent(eventId);
    return;
  }
  await withMockLatency(() => {
    const { event } = requireEditable(eventId);
    if (readMockCookie("tickeasy_mock_event_review") === "error") throw new ApiError("CATALOG_IDENTITY_UNAVAILABLE", "Deletion unavailable", 503);
    if (event) writeReviewRecord(event, null, true);
    return { data: null, meta: {} };
  });
}
