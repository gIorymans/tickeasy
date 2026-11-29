import {
    API_PATHS,
    ATTENDEE_EXPORT_POLL_MS,
    ATTENDEE_EXPORT_TIMEOUT_MS,
    isMockApiDomain,
} from "@/config/api";
import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import { readContract } from "@/lib/api/contract";
import {
    fallbackAttendeeFileName,
    toAttendeeQuery,
    toAttendeesData,
    toExportBody,
    toPaginationMeta,
} from "@/lib/organization/attendees-map";
import { pollExport } from "@/lib/organization/export-poll";
import {
    MOCK_ATTENDEES_COOKIE,
    mockExportOrgAttendees,
    mockGetOrgAttendees,
} from "@/mocks/org-attendees.mock";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";
import {
    attendeeExportApiSchema,
    attendeePageApiSchema,
    type AttendeeExportApi,
} from "@/types/org-attendees-api";
import type {
    OrgAttendeeDto,
    OrgAttendeeFilters,
} from "@/types/org-attendees";

const attendeePath = (eventId: string) =>
    `${API_PATHS.orgEvents}/${encodeURIComponent(eventId)}/attendees`;

const exportPath = (eventId: string) =>
    `${API_PATHS.orgEvents}/${encodeURIComponent(eventId)}/attendee-exports`;

export interface OrgAttendeeExportResult {
    rows: OrgAttendeeDto[] | null;
    downloadUrl: string | null;
    fileName: string;
    rowCount: number;
}

async function waitForExport(
    eventId: string,
    exportId: string,
): Promise<AttendeeExportApi> {
    const result = await pollExport<AttendeeExportApi>({
        read: async () => {
            const response = await apiRequest<unknown>(
                `${exportPath(eventId)}/${encodeURIComponent(exportId)}`,
            );
            return readContract(
                attendeeExportApiSchema,
                response.data,
                "attendee-export",
            );
        },
        statusOf: (job) => job.status,
        now: () => Date.now(),
        sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        intervalMs: ATTENDEE_EXPORT_POLL_MS,
        timeoutMs: ATTENDEE_EXPORT_TIMEOUT_MS,
    });
    if (result.outcome === "TIMEOUT")
        throw new ApiError(
            API_ERROR_CODES.ticketExportFailed,
            "Attendee export is still running",
            504,
        );
    if (result.outcome === "FAILED")
        throw new ApiError(
            API_ERROR_CODES.ticketExportFailed,
            result.job?.errorMessage ?? "Attendee export failed",
            500,
        );
    if (!result.job)
        throw new ApiError(
            API_ERROR_CODES.ticketExportFailed,
            "Attendee export has no result",
            500,
        );
    return result.job;
}

export async function loadOrgAttendees(
    eventId: string,
    filters: OrgAttendeeFilters,
    page: number,
    signal?: AbortSignal,
) {
    if (isMockApiDomain("org-attendees")) {
        return withMockLatency(
            () => mockGetOrgAttendees(eventId, filters, page),
            signal,
            readMockCookie(MOCK_ATTENDEES_COOKIE) === "loading" ? 8_000 : 300,
        );
    }
    const response = await apiRequest<unknown>(
        `${attendeePath(eventId)}?${toAttendeeQuery(filters, page)}`,
        { signal },
    );
    const body = readContract(
        attendeePageApiSchema,
        response.data,
        "attendees",
    );
    return { data: toAttendeesData(body), meta: toPaginationMeta(body) };
}

export async function exportOrgAttendees(
    eventId: string,
    filters: OrgAttendeeFilters,
): Promise<OrgAttendeeExportResult> {
    const fallbackName = fallbackAttendeeFileName(eventId, filters);
    if (isMockApiDomain("org-attendees")) {
        const response = await withMockLatency(
            () => mockExportOrgAttendees(eventId, filters),
            undefined,
            readMockCookie(MOCK_ATTENDEES_COOKIE) === "large" ? 1_500 : 500,
        );
        return {
            rows: response.data,
            downloadUrl: null,
            fileName: fallbackName,
            rowCount: response.data.length,
        };
    }
    const created = await apiRequest<unknown>(exportPath(eventId), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: toExportBody(filters),
    });
    const job = readContract(
        attendeeExportApiSchema,
        created.data,
        "attendee-exports",
    );
    const completed =
        job.status === "COMPLETED" ? job : await waitForExport(eventId, job.exportId);
    if (!completed.downloadUrl)
        throw new ApiError(
            API_ERROR_CODES.ticketExportStorageUnavailable,
            "Attendee export file is not available",
            503,
        );
    return {
        rows: null,
        downloadUrl: completed.downloadUrl,
        fileName: completed.fileName ?? fallbackName,
        rowCount: completed.rowCount ?? 0,
    };
}
