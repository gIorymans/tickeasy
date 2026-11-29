import { isMockApiDomain } from "@/config/api";
import { mockListSettlements } from "@/mocks/admin-settlements.mock";
import { fetchLegalChanges } from "@/services/admin-legal-change-service";
import { fetchOrganizerApplications } from "@/services/admin-organizer-application-service";
import { fetchEventReviews } from "@/services/admin-review-service";
import { loadSettlementRows } from "@/services/admin-settlements-service";
import type {
  EventReviewType,
  LegalChangeRow,
  OrganizationType,
  OrganizerApplicationRow,
  SettlementRowDto,
  SettlementStatus,
} from "@/types/admin";

/** Rows the inbox shows per table (TASK 03: short tables, the full queue is one click away). */
const INBOX_ROW_LIMIT = 5;

/** Requests an admin still has to decide: not yet claimed, or claimed and under review. */
const OPEN_STATUSES = ["SUBMITTED", "REVIEWING"] as const;

export type InboxOrganizerRequestType = "NEW_APPLICATION" | "LEGAL_CHANGE" | "BANK_CHANGE";

/** One organizer application or legal change request waiting for a decision. */
export interface InboxOrganizerItem {
  id: string;
  requestType: InboxOrganizerRequestType;
  legalName: string;
  /** Unknown for a legal change: Identity does not return it in the change queue. */
  orgType: OrganizationType | null;
  submittedAt: string | null;
  slaDueAt: string | null;
  status: (typeof OPEN_STATUSES)[number];
}

export interface InboxOrganizerPayload {
  /** The open requests with the nearest SLA deadline first. */
  rows: InboxOrganizerItem[];
  /** Every open application and legal change request. */
  total: number;
}

function fromApplication(row: OrganizerApplicationRow & { status: InboxOrganizerItem["status"] }): InboxOrganizerItem {
  return {
    id: row.id,
    requestType: "NEW_APPLICATION",
    legalName: row.legalName,
    orgType: row.orgType,
    submittedAt: row.submittedAt,
    slaDueAt: row.slaDueAt,
    status: row.status,
  };
}

function fromLegalChange(row: LegalChangeRow & { status: InboxOrganizerItem["status"] }): InboxOrganizerItem {
  return {
    id: row.id,
    requestType: row.changeType === "PAYOUT_ACCOUNT" ? "BANK_CHANGE" : "LEGAL_CHANGE",
    legalName: row.legalName,
    orgType: null,
    submittedAt: row.submittedAt,
    slaDueAt: row.slaDueAt,
    status: row.status,
  };
}

/** Nearest deadline first; a request without a deadline goes last, oldest submission first. */
function bySla(a: InboxOrganizerItem, b: InboxOrganizerItem): number {
  const due = (item: InboxOrganizerItem) => (item.slaDueAt ? Date.parse(item.slaDueAt) : Number.POSITIVE_INFINITY);
  const submitted = (item: InboxOrganizerItem) => (item.submittedAt ? Date.parse(item.submittedAt) : 0);
  return due(a) - due(b) || submitted(a) - submitted(b);
}

/**
 * Open organizer applications and legal change requests for the admin inbox. Identity has one queue
 * per kind and status, so each open status of each queue is read as one short page, oldest first
 * (the SLA runs from submission), then merged.
 * @throws ApiError when any queue request fails
 */
export async function fetchOrganizerInbox(signal?: AbortSignal): Promise<InboxOrganizerPayload> {
  const page = { keyword: "", sort: "submittedAt", direction: "asc", page: 1, pageSize: INBOX_ROW_LIMIT } as const;
  const [applications, changes] = await Promise.all([
    Promise.all(
      OPEN_STATUSES.map(async (status) => {
        const result = await fetchOrganizerApplications({ ...page, type: null, status }, signal);
        return { total: result.total, rows: result.rows.map((row) => fromApplication({ ...row, status })) };
      }),
    ),
    Promise.all(
      OPEN_STATUSES.map(async (status) => {
        const result = await fetchLegalChanges({ ...page, status }, signal);
        return { total: result.total, rows: result.rows.map((row) => fromLegalChange({ ...row, status })) };
      }),
    ),
  ]);
  const pages = [...applications, ...changes];
  return {
    rows: pages.flatMap((result) => result.rows).sort(bySla).slice(0, INBOX_ROW_LIMIT),
    total: pages.reduce((sum, result) => sum + result.total, 0),
  };
}

// ---------------------------------------------------------------------------
// Events waiting for review (Catalog) and settlements to act on (Analytics)
// ---------------------------------------------------------------------------

/** One event submission or important change waiting for a decision. */
export interface InboxEventItem {
  id: string;
  eventName: string;
  organizerName: string;
  reviewType: EventReviewType;
  nearestPerformanceAt: string | null;
  /** Claimed by an admin, so already under review. */
  reviewing: boolean;
}

export interface InboxEventPayload {
  rows: InboxEventItem[];
  total: number;
}

/**
 * Submitted events with the nearest performance first, from the event review queue.
 * @throws ApiError when Catalog fails
 */
export async function fetchEventInbox(signal?: AbortSignal): Promise<InboxEventPayload> {
  const response = await fetchEventReviews(
    {
      status: "NEW_SUBMITTED",
      keyword: "",
      sort: "nearestPerformanceAt",
      direction: "asc",
      page: 1,
      pageSize: INBOX_ROW_LIMIT,
    },
    signal,
  );
  return {
    rows: response.data.slice(0, INBOX_ROW_LIMIT).map((row) => ({
      id: row.id,
      eventName: row.event_name,
      organizerName: row.organizer_name,
      reviewType: row.review_type,
      nearestPerformanceAt: row.nearest_performance_at || null,
      reviewing: row.assignee !== null,
    })),
    total: response.meta.counts_by_status.NEW_SUBMITTED + response.meta.counts_by_status.CHANGE_SUBMITTED,
  };
}

/** Settlements an admin still has to approve, release or pay out. */
const OPEN_SETTLEMENT_STATUSES: readonly SettlementStatus[] = ["CALCULATED", "ON_HOLD", "APPROVED", "PARTIALLY_PAID"];

export interface InboxSettlementItem {
  id: string;
  eventName: string;
  organizerName: string;
  payoutDueAt: string;
  netRevenue: number;
  status: SettlementStatus;
}

export interface InboxSettlementPayload {
  rows: InboxSettlementItem[];
  total: number;
}

/**
 * Open settlements with the nearest payout deadline first, from Analytics unless the
 * `admin-settlements` domain is mocked.
 * @throws ApiError when Analytics fails
 */
export async function fetchSettlementInbox(signal?: AbortSignal): Promise<InboxSettlementPayload> {
  let rows: SettlementRowDto[];
  if (isMockApiDomain("admin-settlements")) {
    const pages = await Promise.all(
      OPEN_SETTLEMENT_STATUSES.map(async (status) =>
        (await mockListSettlements({ status, sort: "payoutDueAt", direction: "asc", page: 1, pageSize: 1_000 }, signal)).data.items,
      ),
    );
    rows = pages.flat();
  } else {
    rows = (await loadSettlementRows(signal)).filter((row) => OPEN_SETTLEMENT_STATUSES.includes(row.status));
  }
  rows.sort((a, b) => Date.parse(a.payout_due_at) - Date.parse(b.payout_due_at));
  return {
    rows: rows.slice(0, INBOX_ROW_LIMIT).map((row) => ({
      id: row.id,
      eventName: row.event_name,
      organizerName: row.organizer_name,
      payoutDueAt: row.payout_due_at,
      netRevenue: row.net_revenue,
      status: row.status,
    })),
    total: rows.length,
  };
}
