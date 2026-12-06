import { API_PATHS } from "@/config/api";
import { ApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import type { ApiResponse } from "@/lib/api/types";
import { toTextBody } from "@/lib/i18n/localized-text";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { eventEditChanges, immediateEventEdit } from "@/lib/organization/event-edit";
import { fetchOrgEventOverview } from "@/services/org-event-overview-service";
import { loadOrgEventEditor, replaceOrgEventBanner, toVenueBody } from "@/services/org-event-service";
import type { EventChangeRequestResponseDto } from "@/types/catalog";
import type { EventEditSection, OrgEventEditData } from "@/types/org-event-edit";

const JSON_HEADERS = { "Content-Type": "application/json" };
const eventPath = (eventId: string) => `${API_PATHS.orgEvents}/${encodeURIComponent(eventId)}`;

/** Gateway payload of `EventChangeRequestResponse`, the fields this screen reads. */
interface ChangeRequestDto {
  id: string;
  status: "PENDING" | "IN_REVIEW" | "APPROVED" | "REJECTED" | "CANCELLED";
  reason: string;
  submittedAt: string;
}

type OpenStatus = "PENDING" | "IN_REVIEW";
const isOpen = (request: ChangeRequestDto): request is ChangeRequestDto & { status: OpenStatus } => request.status === "PENDING" || request.status === "IN_REVIEW";

/**
 * Loads an approved event for editing: its content and sessions from the catalog, the sold tickets
 * per performance from the overview, and the change request still waiting for review, if any.
 * @throws ApiError any gateway failure; the screen shows it with a retry
 */
export async function loadApprovedEventEdit(eventId: string): Promise<OrgEventEditData> {
  const [{ values }, overview, requests] = await Promise.all([
    loadOrgEventEditor(eventId),
    fetchOrgEventOverview(eventId).catch(() => null),
    apiRequest<ChangeRequestDto[]>(`${eventPath(eventId)}/change-requests`),
  ]);
  const pending = requests.data.find(isOpen);
  return {
    values,
    inventory: (overview?.inventory ?? []).map((row) => ({ sessionId: row.session_id, ticketClassId: row.ticket_class_id, sold: row.tickets_sold })),
    // The catalog fixes ticket configuration and the refund policy at the first approval.
    seatMapLocked: true,
    pendingChange: pending ? { status: pending.status, reason: pending.reason, submittedAt: pending.submittedAt } : null,
  };
}

/**
 * Saves one section of an approved event.
 * - What buyers see and the catalog lets change at once (description, FAQs, banner) is saved right away.
 * - What the reviewer approved (name, venue) goes in one change request with the `reason`, and the public
 *   event keeps the approved version until it is accepted.
 * - Performance times have nothing immediate: every change goes in a change request.
 * Ticket classes still answer as unavailable: the catalog fixes them at the first approval and its
 * change request carries no ticket class field.
 * @throws ApiError `CLIENT_CATALOG_EDIT_UNAVAILABLE` for ticket classes, or any gateway failure
 */
export async function saveApprovedEventEdit(eventId: string, next: EventDraftValues, section: EventEditSection, reason: string | null): Promise<OrgEventEditData> {
  if (section === "ticketClasses") throw new ApiError("CLIENT_CATALOG_EDIT_UNAVAILABLE", "Editing this section is not available yet", 503);
  const data = await loadApprovedEventEdit(eventId);
  if (section === "sessions") {
    if (reason !== null) await requestSessionChanges(eventId, data.values.sessions, next.sessions, reason);
    return loadApprovedEventEdit(eventId);
  }
  const current = immediateEventEdit(data.values, next, section);

  if (current.bannerUrl !== data.values.bannerUrl && current.bannerUrl.startsWith("data:")) {
    await replaceOrgEventBanner(eventId, current.bannerUrl, current.bannerName);
  }
  const contentChanged = JSON.stringify([current.description, current.faqs.map(({ question, answer }) => ({ question, answer }))])
    !== JSON.stringify([data.values.description, data.values.faqs.map(({ question, answer }) => ({ question, answer }))]);
  if (contentChanged) {
    await apiRequest(eventPath(eventId), {
      method: "PATCH",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        description: toTextBody(current.description),
        faqs: current.faqs.map((faq) => ({ question: toTextBody(faq.question), answer: toTextBody(faq.answer) })),
      }),
    });
  }

  if (reason !== null && eventEditChanges(data.values, next, section, "vi").length) {
    const nameChanged = JSON.stringify(data.values.name) !== JSON.stringify(next.name);
    const venueChanged = JSON.stringify([data.values.venue.name, data.values.venue.address]) !== JSON.stringify([next.venue.name, next.venue.address]);
    await apiRequest(`${eventPath(eventId)}/change-requests`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ...(nameChanged ? { name: toTextBody(next.name) } : {}),
        ...(venueChanged ? { venue: await toVenueBody({ ...next, venue: { ...data.values.venue, name: next.venue.name, address: next.venue.address } }) } : {}),
        reason: reason.trim(),
      }),
    });
  }
  return loadApprovedEventEdit(eventId);
}

const shift = (value: string | null, by: number) => value === null ? null : new Date(Date.parse(value) + by).toISOString();

/**
 * Sends the performances whose times changed in one change request. The check-in window moves by the
 * same amount as the start, so doors still open and close at the same distance from the show.
 */
async function requestSessionChanges(eventId: string, current: EventDraftValues["sessions"], next: EventDraftValues["sessions"], reason: string): Promise<void> {
  const sessions = next.flatMap((session) => {
    const previous = current.find((item) => item.id === session.id);
    if (!previous || !session.startsAt || !session.endsAt) return [];
    if (sameTime(previous.startsAt, session.startsAt) && sameTime(previous.endsAt, session.endsAt)) return [];
    const moved = previous.startsAt ? Date.parse(session.startsAt) - Date.parse(previous.startsAt) : 0;
    return [{ sessionId: session.id, startsAt: session.startsAt, endsAt: session.endsAt, checkinOpensAt: shift(previous.checkinOpensAt, moved), checkinClosesAt: shift(previous.checkinClosesAt, moved) }];
  });
  if (!sessions.length) return;
  await apiRequest(`${eventPath(eventId)}/change-requests`, { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ sessions, reason: reason.trim() }) });
}

function sameTime(a: string | null, b: string | null): boolean {
  return a === b || (a !== null && b !== null && Date.parse(a) === Date.parse(b));
}

/**
 * Every change request submitted for the event, newest first (API 11).
 * @throws ApiError when the call failed
 */
export async function listOrgEventChangeRequests(eventId: string, signal?: AbortSignal): Promise<ApiResponse<EventChangeRequestResponseDto[]>> {
  return apiRequest<EventChangeRequestResponseDto[]>(`${eventPath(eventId)}/change-requests`, { signal });
}

/**
 * One change request of the event with its full diff (API 12).
 * @throws ApiError when the call failed
 */
export async function getOrgEventChangeRequest(eventId: string, requestId: string, signal?: AbortSignal): Promise<ApiResponse<EventChangeRequestResponseDto>> {
  return apiRequest<EventChangeRequestResponseDto>(`${eventPath(eventId)}/change-requests/${encodeURIComponent(requestId)}`, { signal });
}

/**
 * Organizer withdraws a change request that is still waiting for review (API 13).
 * @throws ApiError when the request was already decided
 */
export async function cancelOrgEventChangeRequest(eventId: string, requestId: string): Promise<ApiResponse<EventChangeRequestResponseDto>> {
  return apiRequest<EventChangeRequestResponseDto>(`${eventPath(eventId)}/change-requests/${encodeURIComponent(requestId)}`, { method: "DELETE" });
}
