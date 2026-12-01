import { API_PATHS } from "@/config/api";
import { ApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import type { ApiResponse, SpringPageDto } from "@/lib/api/types";
import type { ApplicationDecision, EventReviewListQuery } from "@/services/admin-review-service";
import { fetchEventSubmission, fetchEventSubmissionTabCounts } from "@/services/admin-event-submission-service";
import type {
  EventReviewDetailDto,
  EventReviewListMeta,
  EventReviewRowDto,
  EventReviewSessionDto,
  EventReviewStatus,
  EventVersionSnapshotDto,
} from "@/types/admin";
import type {
  EventChangeRequestResponseDto,
  EventChangeRequestStatus,
  FieldDiffResponseDto,
  LocalizedTextDto,
} from "@/types/catalog";

/* ==========================================================================
   Admin Event Change Request Services (API 14-18)
   ========================================================================== */

const BASE = API_PATHS.adminEventChangeRequests;
const MAX_PAGE = 100;
/** The change request queue holds one status per request; the tab spans both open ones. */
const OPEN_STATUSES: EventChangeRequestStatus[] = ["PENDING", "IN_REVIEW"];
/** Change request ids are Mongo ObjectIds; event ids are UUIDs, so the two never collide. */
const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

/** An id of the shared review routes is a change request when it is a Mongo ObjectId. */
export const isChangeRequestId = (id: string): boolean => OBJECT_ID.test(id);

const text = (value: unknown, fallback = ""): string => {
  const localized = value as LocalizedTextDto | null | undefined;
  if (!localized) return fallback;
  return localized.vi || localized.en || fallback;
};

const shortId = (id: string) => id.slice(0, 8);

async function listStatus(status: EventChangeRequestStatus, size: number, assignedToMe: boolean, signal?: AbortSignal): Promise<SpringPageDto<EventChangeRequestResponseDto>> {
  const params = new URLSearchParams({ status, page: "0", size: String(size) });
  if (assignedToMe) params.set("assignedToMe", "true");
  return (await apiRequest<SpringPageDto<EventChangeRequestResponseDto>>(`${BASE}?${params}`, { signal })).data;
}

/**
 * Change requests waiting for a decision, claimed or not, for the sidebar badge.
 * @throws ApiError when the call failed
 */
export async function fetchChangeRequestPendingCount(signal?: AbortSignal): Promise<number> {
  const [pending, inReview] = await Promise.all([listStatus("PENDING", 1, false, signal), listStatus("IN_REVIEW", 1, false, signal)]);
  return pending.totalElements + inReview.totalElements;
}

/** A cancelled request can no longer change the event; the queue tabs have no state of their own for it. */
function tabOf(cr: EventChangeRequestResponseDto): EventReviewStatus {
  if (cr.status === "APPROVED") return "APPROVED";
  if (cr.status === "REJECTED" || cr.status === "CANCELLED") return "REJECTED";
  return "CHANGE_SUBMITTED";
}

function assigneeOf(cr: EventChangeRequestResponseDto) {
  return cr.assignedAdminId ? { account_id: cr.assignedAdminId, name: shortId(cr.assignedAdminId) } : null;
}

interface VenueChange {
  name?: LocalizedTextDto;
  city?: { code?: string; name?: LocalizedTextDto };
}

interface SessionChange {
  sessionId: string;
  startsAt: string;
  endsAt: string;
  checkinOpensAt?: string;
  checkinClosesAt?: string;
}

/** The values the organizer proposed, applied on top of what the catalog serves today. */
function applyProposal(base: EventReviewDetailDto, cr: EventChangeRequestResponseDto): EventReviewDetailDto {
  const changes = cr.requestedChanges ?? {};
  const proposed: EventReviewDetailDto = { ...base };

  if (changes.name?.newValue) proposed.event_name = text(changes.name.newValue, base.event_name);

  const venue = changes.venue?.newValue as VenueChange | undefined;
  if (venue) {
    proposed.venue_name = text(venue.name, base.venue_name);
    if (venue.city) {
      proposed.city_code = venue.city.code ?? base.city_code;
      proposed.city_name = text(venue.city.name, base.city_name);
    }
  }

  const sessions = changes.sessions?.newValue as SessionChange[] | undefined;
  if (Array.isArray(sessions)) {
    proposed.sessions = base.sessions.map((session) => {
      const changed = sessions.find((item) => item.sessionId === session.id);
      if (!changed) return session;
      return {
        ...session,
        starts_at: changed.startsAt,
        ends_at: changed.endsAt,
        check_in_starts_at: changed.checkinOpensAt || session.check_in_starts_at,
        check_in_ends_at: changed.checkinClosesAt || session.check_in_ends_at,
      };
    });
  }

  if (typeof changes.saleStartAt?.newValue === "string") proposed.sale_start_at = changes.saleStartAt.newValue;

  return proposed;
}

/** What the public page shows now, for the "Đang hiển thị" column of the diff. */
function toSnapshot(detail: EventReviewDetailDto): EventVersionSnapshotDto {
  return {
    event_name: detail.event_name,
    venue_name: detail.venue_name,
    city_name: detail.city_name,
    sessions: detail.sessions,
    ticket_classes: detail.ticket_classes,
    refund_policy: detail.refund_policy,
    banner_url: detail.banner_url ?? null,
    description_html: detail.description_html,
  };
}

/** Catalog fields the queue reads; the event itself supplies the name, city and schedule. */
async function toRow(cr: EventChangeRequestResponseDto, signal?: AbortSignal): Promise<EventReviewRowDto> {
  const base = await fetchEventSubmission(cr.eventId, signal).catch(() => null);
  const changes: Record<string, FieldDiffResponseDto> = cr.requestedChanges ?? {};
  const proposed = base ? applyProposal(base, cr) : null;
  const nameFromChange = text(changes.name?.newValue, text(changes.name?.oldValue));

  const row: EventReviewRowDto = {
    id: cr.id,
    event_name: proposed?.event_name || nameFromChange,
    organizer_id: cr.orgId,
    organizer_name: shortId(cr.orgId),
    review_type: "IMPORTANT_CHANGE",
    category_id: proposed?.category_id ?? "",
    category_slug: proposed?.category_slug ?? "",
    category_name: proposed?.category_name ?? "",
    city_code: proposed?.city_code ?? "",
    city_name: proposed?.city_name ?? "",
    venue_name: proposed?.venue_name ?? "",
    submitted_at: cr.submittedAt ?? proposed?.submitted_at ?? "",
    nearest_performance_at: proposed?.nearest_performance_at ?? cr.submittedAt ?? "",
    sale_start_at: proposed?.sale_start_at ?? null,
    status: tabOf(cr),
    assignee: assigneeOf(cr),
    total_capacity: proposed?.total_capacity ?? 0,
    min_price: proposed?.min_price ?? 0,
    max_price: proposed?.max_price ?? 0,
    session_count: proposed?.session_count ?? 0,
    change_summary: cr.reason,
    banner_url: proposed?.banner_url ?? null,
  };
  return row;
}

/** Keeps the per-row event lookups bounded instead of firing the whole queue at the gateway at once. */
async function mapWithLimit<T, R>(items: T[], limit: number, map: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await map(items[index]);
    }
  }));
  return results;
}

const sortKeyOf = (row: EventReviewRowDto, sort: EventReviewListQuery["sort"]) => {
  if (sort === "eventName") return row.event_name.toLowerCase();
  if (sort === "organizerName") return row.organizer_id;
  if (sort === "nearestPerformanceAt") return row.nearest_performance_at;
  return row.submitted_at;
};

/**
 * One page of the change request queue plus the tab counts (API 14).
 * The catalog pages by status, so the two open statuses are merged and sorted here.
 * @throws ApiError when the call failed
 */
export async function fetchAdminChangeRequestReviews(query: EventReviewListQuery, signal?: AbortSignal): Promise<ApiResponse<EventReviewRowDto[], EventReviewListMeta>> {
  const mine = query.assignee === "mine";
  const [counts, openCounts] = await Promise.all([
    fetchEventSubmissionTabCounts(signal),
    Promise.all(OPEN_STATUSES.map((status) => listStatus(status, 1, false, signal))),
  ]);
  const pages = await Promise.all(OPEN_STATUSES.map((status) => listStatus(status, MAX_PAGE, mine, signal)));

  let items = pages.flatMap((page) => page.content);
  if (query.assignee === "unassigned") items = items.filter((item) => !item.assignedAdminId);
  if (query.assignee === "others") items = items.filter((item) => item.assignedAdminId);

  // The event supplies the name, city and schedule the queue shows, so every row is resolved before sorting.
  const resolved = await mapWithLimit(items, 10, async (cr) => ({ cr, row: await toRow(cr, signal) }));
  const keyword = query.keyword.trim().toLowerCase();
  const matched = keyword
    ? resolved.filter(({ cr, row }) => row.event_name.toLowerCase().includes(keyword) || cr.eventId.toLowerCase().includes(keyword) || cr.orgId.toLowerCase().includes(keyword))
    : resolved;

  const direction = query.direction === "desc" ? -1 : 1;
  const sorted = matched.map(({ row }) => row).sort((a, b) => {
    const left = sortKeyOf(a, query.sort);
    const right = sortKeyOf(b, query.sort);
    return (left < right ? -1 : left > right ? 1 : 0) * direction;
  });
  const total = sorted.length;
  const slice = sorted.slice((query.page - 1) * query.pageSize, query.page * query.pageSize);

  return {
    data: slice,
    meta: {
      total,
      page: query.page,
      page_size: query.pageSize,
      has_next: query.page * query.pageSize < total,
      counts_by_status: {
        NEW_SUBMITTED: counts.NEW_SUBMITTED,
        CHANGE_SUBMITTED: openCounts[0].totalElements + openCounts[1].totalElements,
        APPROVED: counts.APPROVED,
        REJECTED: counts.REJECTED,
      },
    },
  };
}

/**
 * One change request with the proposal applied on the event the catalog serves today (API 15).
 * Returns null when the request no longer exists.
 * @throws ApiError when the call failed
 */
export async function fetchAdminChangeRequestReview(requestId: string, signal?: AbortSignal): Promise<EventReviewDetailDto | null> {
  let cr: EventChangeRequestResponseDto;
  try {
    cr = (await apiRequest<EventChangeRequestResponseDto>(`${BASE}/${encodeURIComponent(requestId)}`, { signal })).data;
  } catch (error) {
    if ((error as { status?: number }).status === 404) return null;
    throw error;
  }

  const base = await fetchEventSubmission(cr.eventId, signal).catch(() => null);
  if (!base) {
    // The event is gone or not readable: show what the request itself carries, never invented content.
    return {
      id: cr.id,
      event_name: text(cr.requestedChanges?.name?.newValue, text(cr.requestedChanges?.name?.oldValue)),
      organizer_id: cr.orgId,
      organizer_name: shortId(cr.orgId),
      review_type: "IMPORTANT_CHANGE",
      category_id: "", category_slug: "", category_name: "",
      city_code: "", city_name: "", venue_name: "",
      submitted_at: cr.submittedAt ?? "",
      nearest_performance_at: cr.submittedAt ?? "",
      sale_start_at: null,
      status: tabOf(cr),
      assignee: assigneeOf(cr),
      total_capacity: 0,
      min_price: 0,
      max_price: 0,
      session_count: 0,
      change_summary: cr.reason,
      banner_url: null,
      organizer_status: "ACTIVE",
      description_html: "",
      rules_text: "",
      faqs: [],
      sessions: [] as EventReviewSessionDto[],
      ticket_classes: [],
      seat_map: null,
      refund_policy: { type: "NO_REFUND" },
      vouchers: [],
      fee_rate: { rate_percent: 0, source: "DEFAULT" },
      change_reason: cr.reason,
    };
  }

  const proposed = applyProposal(base, cr);
  return {
    ...proposed,
    id: cr.id,
    review_type: "IMPORTANT_CHANGE",
    status: tabOf(cr),
    submitted_at: cr.submittedAt ?? base.submitted_at,
    assignee: assigneeOf(cr),
    change_summary: cr.reason,
    change_reason: cr.reason,
    current_version: toSnapshot(base),
  };
}

/**
 * Records a decision on a change request (API 16-18).
 * The catalog has no release for change requests, so only claim, approve and reject are accepted.
 * @throws ApiError when the call failed
 */
export async function decideAdminChangeRequest(requestId: string, decision: ApplicationDecision): Promise<void> {
  const path = `${BASE}/${encodeURIComponent(requestId)}`;
  const json = { "Content-Type": "application/json" };
  switch (decision.kind) {
    case "claim":
      await apiRequest<unknown>(`${path}/claim`, { method: "POST" });
      return;
    case "approve":
      await apiRequest<unknown>(`${path}/approve`, { method: "POST", headers: json, body: JSON.stringify({ reviewNote: "" }) });
      return;
    case "reject": {
      const reason = [decision.reasonLabel, decision.note].map((part) => part.trim()).filter(Boolean).join(": ");
      await apiRequest<unknown>(`${path}/reject`, { method: "POST", headers: json, body: JSON.stringify({ reason }) });
      return;
    }
    default:
      throw new ApiError("CLIENT_CATALOG_REVIEW_UNSUPPORTED", "Change requests can only be claimed, approved or rejected", 400);
  }
}
