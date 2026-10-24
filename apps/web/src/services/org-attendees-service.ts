import { IS_MOCK_API } from "@/config/api";
import { ApiError } from "@/lib/api/api-error";
import {
    MOCK_ATTENDEES_COOKIE,
    mockExportOrgAttendees,
    mockGetOrgAttendees,
} from "@/mocks/org-attendees.mock";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";
import type { OrgAttendeeFilters } from "@/types/org-attendees";

function requireAdapter() {
    if (!IS_MOCK_API)
        throw new ApiError(
            "TICKETING_ATTENDEES_UNAVAILABLE",
            "Attendee Gateway is not connected",
            503,
        );
}

/** Load a masked attendee page; the real FR17 Gateway contract is not available yet. */
export async function loadOrgAttendees(
    eventId: string,
    filters: OrgAttendeeFilters,
    page: number,
    signal?: AbortSignal,
) {
    requireAdapter();
    return withMockLatency(
        () => mockGetOrgAttendees(eventId, filters, page),
        signal,
        readMockCookie(MOCK_ATTENDEES_COOKIE) === "loading" ? 8_000 : 300,
    );
}

/** Retrieve the complete filtered export after a fresh event/membership authorization check. */
export async function exportOrgAttendees(
    eventId: string,
    filters: OrgAttendeeFilters,
) {
    requireAdapter();
    return withMockLatency(
        () => mockExportOrgAttendees(eventId, filters),
        undefined,
        readMockCookie(MOCK_ATTENDEES_COOKIE) === "large" ? 1_500 : 500,
    );
}
