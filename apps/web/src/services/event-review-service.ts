import { API_PATHS } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import type { ApiResponse } from "@/lib/api/types";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { deleteOrgEvent, loadOrgEventEditor, updateOrgEvent } from "@/services/org-event-service";
import { syncOrgEventTicketing } from "@/services/org-event-ticketing-service";
import type { EventSubmissionResponseDto } from "@/types/catalog";

/** Loads authorized draft/rejection metadata for the event creator. */
export async function loadEventEditor(eventId: string) {
  return { data: await loadOrgEventEditor(eventId), meta: {} };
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

/** Saves final edits/translations and submits the event to Catalog for admin approval. */
export async function submitEventReview(
  eventId: string,
  _id: string,
  values: EventDraftValues,
): Promise<ApiResponse<{ id: string }>> {
  // Translations are edited at review, after the steps that saved the content; save them first.
  await updateOrgEvent(eventId, values);
  await syncOrgEventTicketing(eventId, values.ticketing, () => undefined);
  // The catalog re-validates sessions, tickets and policies; the event already exists server-side after step 1.
  await submitEventSubmission(eventId);
  return { data: { id: eventId }, meta: {} };
}

/** Removes an unapproved draft/rejected event from the server. */
export async function removeEventReviewDraft(eventId: string): Promise<void> {
  // A draft that never reached the server only exists in this browser.
  if (eventId !== "new") await deleteOrgEvent(eventId);
}
