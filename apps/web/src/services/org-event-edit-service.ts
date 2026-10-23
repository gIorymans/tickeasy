import { IS_MOCK_API } from "@/config/api";
import { ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import { eventDraftSchema, type EventDraftValues } from "@/lib/organization/event-draft";
import { eventEditChanges, eventEditIssues, immediateEventEdit } from "@/lib/organization/event-edit";
import { mockGetEventEdit } from "@/mocks/org-event-edit.mock";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";
import { writeReviewRecord } from "@/mocks/org-event-review.mock";
import { mockGetCurrentMembership, mockGetOrgEvent } from "@/mocks/org-workspace.mock";
import type { EventEditSection, OrgEventEditData } from "@/types/org-event-edit";

function requireAdapter() { if (!IS_MOCK_API) throw new ApiError("CATALOG_EDIT_UNAVAILABLE", "Event edit API is unavailable", 503); }

/** Load an authorized approved event; errors remain visible and can be retried. */
export async function loadApprovedEventEdit(eventId: string): Promise<ApiResponse<OrgEventEditData>> {
  requireAdapter();
  return withMockLatency(() => {
    if (readMockCookie("tickeasy_mock_event_edit") === "load-error") throw new ApiError("CATALOG_EDIT_UNAVAILABLE", "Cannot load editor", 503);
    return { data: mockGetEventEdit(eventId), meta: {} };
  });
}

/** Recheck authorization and inventory at mutation time; public catalog stays on the approved version. */
export async function saveApprovedEventEdit(eventId: string, next: EventDraftValues, section: EventEditSection, reason: string | null): Promise<ApiResponse<OrgEventEditData>> {
  requireAdapter();
  return withMockLatency(() => {
    const event = structuredClone(mockGetOrgEvent(eventId).data);
    const membership = mockGetCurrentMembership().data;
    if (!membership || !["ORG_MANAGER", "EVENT_MANAGER"].includes(membership.role_code)) throw new ApiError("ORG_EVENT_FORBIDDEN", "No permission", 403);
    if (!["APPROVED", "PUBLISHED"].includes(event.status)) throw new ApiError("CATALOG_EVENT_NOT_EDITABLE", "Event is no longer editable", 409);
    const data = mockGetEventEdit(eventId);
    eventDraftSchema.parse(next);
    if (eventEditIssues(data, next, section).length) throw new ApiError("CATALOG_EDIT_INVALID", "Check edited fields", 422);
    if (reason !== null && (!reason.trim() || event.change_request?.status === "PENDING")) throw new ApiError("CATALOG_CHANGE_PENDING", "Cannot submit this change request", 409);
    if (readMockCookie("tickeasy_mock_event_edit") === "save-error") throw new ApiError("CATALOG_EDIT_UNAVAILABLE", "Cannot save changes", 503);
    const current = immediateEventEdit(data.values, next, section);
    if (eventEditIssues(data, current, section).length) throw new ApiError("CATALOG_EDIT_INVALID", "Immediate changes exceed current capacity", 422);
    const changes = eventEditChanges(data.values, next, section, "vi");
    if (reason !== null && changes.length) event.change_request = { status: "PENDING", submitted_at: new Date().toISOString(), reason: reason.trim(), review_note: null };
    writeReviewRecord(event, current, false, false, reason !== null ? next : undefined);
    return { data: { ...data, values: current }, meta: {} };
  });
}
