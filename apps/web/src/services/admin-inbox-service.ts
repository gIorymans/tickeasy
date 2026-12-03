import { API_PATHS } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import { readContract } from "@/lib/api/contract";
import type { SpringPageDto } from "@/lib/api/types";
import { identityDataRequest } from "@/lib/identity/client";
import { fetchAdminEventReviewCounts } from "@/services/admin-event-submission-service";
import { fetchLegalChanges } from "@/services/admin-legal-change-service";
import { fetchOrganizerApplications } from "@/services/admin-organizer-application-service";
import type {
  OrganizationType,
  OrganizerApplicationStatus,
  QueueCountsDto,
  SettlementStatus,
} from "@/types/admin";
import { settlementPageApiSchema } from "@/types/admin-api";
import type { EventChangeRequestResponseDto, LocalizedTextDto } from "@/types/catalog";

// ---------------------------------------------------------------------------
// Shared inbox types (composed from Identity, Catalog and Analytics lists - C2)
// ---------------------------------------------------------------------------

export type OrgApplicationType = "NEW_APPLICATION" | "LEGAL_CHANGE" | "BANK_CHANGE";

export interface InboxOrganizerRow {
  id: string;
  legalName: string;
  orgType: OrganizationType | null;
  submittedAt: string | null;
  slaDueAt: string | null;
  status: OrganizerApplicationStatus;
  requestType: OrgApplicationType;
}

export type EventReviewType = "NEW_EVENT" | "IMPORTANT_CHANGE";
export type EventReviewStatus = "SUBMITTED" | "REVIEWING";

export interface InboxEventRow {
  id: string;
  eventName: string;
  organizerName: string;
  reviewType: EventReviewType;
  submittedAt: string;
  nearestPerformanceAt: string | null;
  status: EventReviewStatus;
}

export interface InboxSettlementRow {
  id: string;
  eventName: string;
  organizerName: string;
  payoutDueAt: string | null;
  netRevenue: number;
  status: SettlementStatus;
}

export interface InboxSection<T> {
  rows: T[];
  total: number;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const MAX_ORGANIZER_ROWS = 7;
const MAX_EVENT_ROWS = 5;
const MAX_SETTLEMENT_ROWS = 5;

const ACTIONABLE_SETTLEMENT_STATUSES: readonly SettlementStatus[] = [
  "CALCULATED",
  "ON_HOLD",
  "APPROVED",
  "PARTIALLY_PAID",
];

function compareIsoAscNullsLast(left: string | null, right: string | null): number {
  if (left && right) return left < right ? -1 : left > right ? 1 : 0;
  if (left) return -1;
  if (right) return 1;
  return 0;
}

function localizedText(value: unknown, fallback = ""): string {
  const localized = value as LocalizedTextDto | null | undefined;
  if (!localized) return fallback;
  return localized.vi || localized.en || fallback;
}

function shortId(id: string): string {
  return id.slice(0, 8);
}

// ---------------------------------------------------------------------------
// Table 1 – Organizer applications & legal changes (Identity)
// ---------------------------------------------------------------------------

export async function fetchInboxOrganizers(
  signal?: AbortSignal,
): Promise<InboxSection<InboxOrganizerRow>> {
  const [counts, submittedApps, reviewingApps, submittedChanges, reviewingChanges] =
    await Promise.all([
      identityDataRequest<QueueCountsDto>(API_PATHS.adminQueueCounts, { signal }),
      fetchOrganizerApplications(
        { status: "SUBMITTED", sort: "slaDueAt", direction: "asc", page: 1, pageSize: 5, keyword: "", type: null },
        signal,
      ),
      fetchOrganizerApplications(
        { status: "REVIEWING", sort: "slaDueAt", direction: "asc", page: 1, pageSize: 5, keyword: "", type: null },
        signal,
      ),
      fetchLegalChanges(
        { status: "SUBMITTED", sort: "slaDueAt", direction: "asc", page: 1, pageSize: 5, keyword: "" },
        signal,
      ),
      fetchLegalChanges(
        { status: "REVIEWING", sort: "slaDueAt", direction: "asc", page: 1, pageSize: 5, keyword: "" },
        signal,
      ),
    ]);

  const appRows: InboxOrganizerRow[] = [...submittedApps.rows, ...reviewingApps.rows].map(
    (row) => ({
      id: row.id,
      legalName: row.legalName,
      orgType: row.orgType,
      submittedAt: row.submittedAt,
      slaDueAt: row.slaDueAt,
      status: row.status,
      requestType: "NEW_APPLICATION",
    }),
  );

  const changeRows: InboxOrganizerRow[] = [
    ...submittedChanges.rows,
    ...reviewingChanges.rows,
  ].map((row) => ({
    id: row.id,
    legalName: row.legalName,
    orgType: null,
    submittedAt: row.submittedAt,
    slaDueAt: row.slaDueAt,
    status: row.status,
    requestType: row.changeType === "PAYOUT_ACCOUNT" ? "BANK_CHANGE" : "LEGAL_CHANGE",
  }));

  const merged = [...appRows, ...changeRows]
    .sort(
      (a, b) =>
        compareIsoAscNullsLast(a.slaDueAt, b.slaDueAt) ||
        compareIsoAscNullsLast(a.submittedAt, b.submittedAt),
    )
    .slice(0, MAX_ORGANIZER_ROWS);

  const total =
    counts.organizerApplications.pending + counts.organizationChangeRequests.pending;

  return { rows: merged, total };
}

// ---------------------------------------------------------------------------
// Table 2 – Event submissions & event change requests (Catalog)
// ---------------------------------------------------------------------------

interface EventSubmissionSummaryApi {
  eventId: string;
  orgId: string;
  name: LocalizedTextDto;
  approvalStatus: "PENDING" | "IN_REVIEW" | "APPROVED" | "REJECTED";
  submittedAt: string | null;
}

interface EventSubmissionDetailApi {
  name?: LocalizedTextDto | null;
  sessions?: { startsAt: string }[] | null;
}

async function listEventSubmissionsByStatus(
  status: "PENDING" | "IN_REVIEW",
  signal?: AbortSignal,
): Promise<EventSubmissionSummaryApi[]> {
  const params = new URLSearchParams({ status, page: "0", size: String(MAX_EVENT_ROWS) });
  const response = await apiRequest<SpringPageDto<EventSubmissionSummaryApi>>(
    `${API_PATHS.adminEventSubmissions}?${params}`,
    { signal },
  );
  return response.data.content;
}

async function listEventChangeRequestsByStatus(
  status: "PENDING" | "IN_REVIEW",
  signal?: AbortSignal,
): Promise<EventChangeRequestResponseDto[]> {
  const params = new URLSearchParams({ status, page: "0", size: String(MAX_EVENT_ROWS) });
  const response = await apiRequest<SpringPageDto<EventChangeRequestResponseDto>>(
    `${API_PATHS.adminEventChangeRequests}?${params}`,
    { signal },
  );
  return response.data.content;
}

async function loadEventSubmissionDetail(
  eventId: string,
  signal?: AbortSignal,
): Promise<EventSubmissionDetailApi | null> {
  try {
    const response = await apiRequest<EventSubmissionDetailApi>(
      API_PATHS.adminEventSubmission(eventId),
      { signal },
    );
    return response.data;
  } catch {
    return null;
  }
}

export async function fetchInboxEvents(
  signal?: AbortSignal,
): Promise<InboxSection<InboxEventRow>> {
  const [counts, pendingSubs, reviewingSubs, pendingChanges, reviewingChanges] =
    await Promise.all([
      fetchAdminEventReviewCounts(signal),
      listEventSubmissionsByStatus("PENDING", signal),
      listEventSubmissionsByStatus("IN_REVIEW", signal),
      listEventChangeRequestsByStatus("PENDING", signal),
      listEventChangeRequestsByStatus("IN_REVIEW", signal),
    ]);

  interface RawInboxEvent {
    id: string;
    eventId: string;
    eventName: string;
    organizerName: string;
    reviewType: EventReviewType;
    submittedAt: string;
    status: EventReviewStatus;
  }

  const subItems: RawInboxEvent[] = [...pendingSubs, ...reviewingSubs].map((item) => ({
    id: item.eventId,
    eventId: item.eventId,
    eventName: localizedText(item.name, shortId(item.eventId)),
    organizerName: shortId(item.orgId),
    reviewType: "NEW_EVENT",
    submittedAt: item.submittedAt ?? "",
    status: item.approvalStatus === "IN_REVIEW" ? "REVIEWING" : "SUBMITTED",
  }));

  const changeItems: RawInboxEvent[] = [...pendingChanges, ...reviewingChanges].map((cr) => {
    const nameFromChange = localizedText(
      cr.requestedChanges?.name?.newValue,
      localizedText(cr.requestedChanges?.name?.oldValue),
    );
    return {
      id: cr.id,
      eventId: cr.eventId,
      eventName: nameFromChange,
      organizerName: shortId(cr.orgId),
      reviewType: "IMPORTANT_CHANGE",
      submittedAt: cr.submittedAt ?? "",
      status: cr.status === "IN_REVIEW" ? "REVIEWING" : "SUBMITTED",
    };
  });

  const topItems = [...subItems, ...changeItems]
    .sort((a, b) => compareIsoAscNullsLast(a.submittedAt || null, b.submittedAt || null))
    .slice(0, MAX_EVENT_ROWS);

  const details = await Promise.all(
    topItems.map((item) => loadEventSubmissionDetail(item.eventId, signal)),
  );

  const rows: InboxEventRow[] = topItems.map((item, index) => {
    const detail = details[index];
    const nearestPerformanceAt =
      (detail?.sessions ?? [])
        .map((session) => session.startsAt)
        .filter(Boolean)
        .sort()[0] ?? null;
    const eventName =
      item.eventName || localizedText(detail?.name, shortId(item.eventId));
    return {
      id: item.id,
      eventName,
      organizerName: item.organizerName,
      reviewType: item.reviewType,
      submittedAt: item.submittedAt,
      nearestPerformanceAt,
      status: item.status,
    };
  });

  const total = counts.eventSubmissions.pending + counts.eventChangeRequests.pending;
  return { rows, total };
}

// ---------------------------------------------------------------------------
// Table 3 – Actionable settlements (Analytics, b7 snapshot names)
// ---------------------------------------------------------------------------

export async function fetchInboxSettlements(
  signal?: AbortSignal,
): Promise<InboxSection<InboxSettlementRow>> {
  const pages = await Promise.all(
    ACTIONABLE_SETTLEMENT_STATUSES.map(async (status) => {
      const params = new URLSearchParams({
        status,
        page: "0",
        size: String(MAX_SETTLEMENT_ROWS),
        sortBy: "payoutDueAt",
        sortDirection: "ASC",
      });
      const response = await apiRequest<unknown>(`${API_PATHS.adminSettlements}?${params}`, {
        signal,
      });
      return readContract(settlementPageApiSchema, response.data, "inbox-settlements");
    }),
  );

  const total = pages.reduce((sum, page) => sum + page.totalElements, 0);

  const rows: InboxSettlementRow[] = pages
    .flatMap((page) => page.content)
    .sort(
      (a, b) =>
        compareIsoAscNullsLast(a.payoutDueAt, b.payoutDueAt) ||
        compareIsoAscNullsLast(a.createdAt, b.createdAt),
    )
    .slice(0, MAX_SETTLEMENT_ROWS)
    .map((item) => ({
      id: item.id,
      eventName:
        item.eventNameVi || item.eventNameEn || item.settlementNumber || item.eventId,
      organizerName: item.organizerName || item.orgId,
      payoutDueAt: item.payoutDueAt,
      netRevenue: item.orgNetAmount,
      status: item.status,
    }));

  return { rows, total };
}
