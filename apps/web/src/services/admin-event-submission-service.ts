import { API_PATHS } from "@/config/api";
import type { CatalogFeeSource } from "@/types/admin";
import { ApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import type { ApiResponse } from "@/lib/api/types";
import type { ApplicationDecision, EventReviewListQuery } from "@/services/admin-review-service";
import type { CityDto, LocalizedTextDto } from "@/types/catalog";
import { toTemplate, type SeatMapDto } from "@/services/org-seat-template-service";
import type {
  AuditEntry,
  AdminEventReviewCountsDto,
  EventReviewDetailDto,
  EventReviewListMeta,
  EventReviewRowDto,
  EventReviewStatus,
  EventReviewTicketClassDto,
} from "@/types/admin";

/* Gateway payloads of the catalog `/admin/event-submissions` endpoints. */
type ApprovalStatus = "PENDING" | "IN_REVIEW" | "APPROVED" | "REJECTED";

interface SubmissionSummaryDto {
  eventId: string;
  orgId: string;
  name: LocalizedTextDto;
  approvalStatus: ApprovalStatus;
  submittedAt: string | null;
  assignedAdminId: string | null;
}

interface SubmissionPageDto { content: SubmissionSummaryDto[]; totalElements: number }

interface SubmissionDetailDto {
  id: string;
  orgId: string;
  name: LocalizedTextDto;
  venue: { name: LocalizedTextDto; city: CityDto | null; maxCapacity: number | null };
  description: LocalizedTextDto | null;
  bannerUrl: string | null;
  rules: LocalizedTextDto | null;
  faqs: { question: LocalizedTextDto; answer: LocalizedTextDto }[] | null;
  saleStartAt: string | null;
  saleEndAt: string | null;
  approval: { status: ApprovalStatus; submittedAt: string | null; assignedAdminId: string | null; reviewNote?: string | null; claimedAt?: string | null; reviewedAt?: string | null; reviewedBy?: string | null } | null;
  refundPolicy: { type: "NON_REFUNDABLE" | "TIERED"; tiers: { minHoursBeforeSession: number; refundRateBp: number }[] | null } | null;
  customZones: { id: string; name: string; color: string | null; capacity: number }[] | null;
  ticketClasses: { id: string; name: LocalizedTextDto; price: number; totalQuantity: number; seatType: "NUMBERED" | "GA"; zones: string[] | null; maxPerOrder: number | null; saleStartAt: string; saleEndAt: string }[] | null;
  sessions: { id: string; sessionNo: number; startsAt: string; endsAt: string; checkinOpensAt: string | null; checkinClosesAt: string | null; status: "SCHEDULED" | "CANCELLED" | "COMPLETED" }[] | null;
  feeRateBp: number | null;
  feeSource: CatalogFeeSource | null;
  category?: LocalizedTextDto | null;
  seatMaps?: SeatMapDto[] | null;
}

const BASE = API_PATHS.adminEventSubmissions;
/** The catalog queue holds one status per request; a tab can span two of them. */
const TAB_STATUSES: Record<EventReviewStatus, ApprovalStatus[]> = {
  NEW_SUBMITTED: ["PENDING", "IN_REVIEW"],
  CHANGE_SUBMITTED: [],
  APPROVED: ["APPROVED"],
  REJECTED: ["REJECTED"],
};
const MAX_PAGE = 100;
const text = (value: LocalizedTextDto | null | undefined) => value?.vi || value?.en || "";
const shortId = (id: string) => id.slice(0, 8);

function tabOf(status: ApprovalStatus): EventReviewStatus {
  return status === "APPROVED" ? "APPROVED" : status === "REJECTED" ? "REJECTED" : "NEW_SUBMITTED";
}

async function listStatus(status: ApprovalStatus, size: number, assignedToMe: boolean, signal?: AbortSignal): Promise<SubmissionPageDto> {
  const params = new URLSearchParams({ status, page: "0", size: String(size) });
  if (assignedToMe) params.set("assignedToMe", "true");
  return (await apiRequest<SubmissionPageDto>(`${BASE}?${params}`, { signal })).data;
}

/**
 * Combined pending, unclaimed, and overdue counts for event submissions and event change requests,
 * plus the configured `slaBusinessDays` from Catalog (`GET /api/v1/admin/event-review-counts`).
 * @throws ApiError when the call failed
 */
export async function fetchAdminEventReviewCounts(signal?: AbortSignal): Promise<AdminEventReviewCountsDto> {
  return (await apiRequest<AdminEventReviewCountsDto>(API_PATHS.adminEventReviewCounts, { signal })).data;
}

/**
 * Events waiting for a decision, claimed or not, read from `/admin/event-review-counts`.
 * @throws ApiError when the call failed
 */
export async function fetchEventSubmissionPendingCount(signal?: AbortSignal): Promise<number> {
  const counts = await fetchAdminEventReviewCounts(signal);
  return counts.eventSubmissions.pending;
}

async function fetchDetail(eventId: string, signal?: AbortSignal): Promise<SubmissionDetailDto> {
  return (await apiRequest<SubmissionDetailDto>(`${BASE}/${encodeURIComponent(eventId)}`, { signal })).data;
}

function toTicketClass(item: NonNullable<SubmissionDetailDto["ticketClasses"]>[number], zones: Map<string, string>): EventReviewTicketClassDto {
  return {
    id: item.id, name: text(item.name), seat_type: item.seatType,
    zone_name: (item.zones ?? []).map((zone) => zones.get(zone) ?? zone).join(", ") || undefined,
    price: item.price, total_quantity: item.totalQuantity, max_per_order: item.maxPerOrder ?? 0,
    sale_start_at: item.saleStartAt, sale_end_at: item.saleEndAt,
  };
}

/** Fields the catalog does not return (organizer name, category) stay empty rather than invented. */
function toRow(summary: SubmissionSummaryDto, detail: SubmissionDetailDto | null): EventReviewRowDto {
  const sessions = detail?.sessions ?? [];
  const classes = detail?.ticketClasses ?? [];
  const prices = classes.map((item) => item.price);
  const upcoming = sessions.map((session) => session.startsAt).sort()[0];
  return {
    id: summary.eventId,
    event_name: text(summary.name),
    organizer_id: summary.orgId,
    organizer_name: shortId(summary.orgId),
    review_type: "NEW_EVENT",
    category_id: "", category_slug: "", category_name: "—",
    city_code: detail?.venue.city?.code ?? "", city_name: text(detail?.venue.city?.name),
    venue_name: text(detail?.venue.name),
    submitted_at: summary.submittedAt ?? "",
    nearest_performance_at: upcoming ?? summary.submittedAt ?? "",
    sale_start_at: detail?.saleStartAt ?? null,
    status: tabOf(summary.approvalStatus),
    assignee: summary.assignedAdminId ? { account_id: summary.assignedAdminId, name: shortId(summary.assignedAdminId) } : null,
    total_capacity: classes.reduce((sum, item) => sum + item.totalQuantity, 0),
    min_price: prices.length ? Math.min(...prices) : 0,
    max_price: prices.length ? Math.max(...prices) : 0,
    session_count: sessions.length,
    banner_url: detail?.bannerUrl ?? null,
  };
}

/**
 * Totals of the four review tabs: pending submissions & change requests come from the single
 * `/admin/event-review-counts` endpoint; approved/rejected totals come from one-row pages.
 * @throws ApiError when the call failed
 */
export async function fetchEventSubmissionTabCounts(signal?: AbortSignal): Promise<Record<EventReviewStatus, number>> {
  const [counts, approved, rejected] = await Promise.all([
    fetchAdminEventReviewCounts(signal),
    listStatus("APPROVED", 1, false, signal),
    listStatus("REJECTED", 1, false, signal),
  ]);
  return {
    NEW_SUBMITTED: counts.eventSubmissions.pending,
    CHANGE_SUBMITTED: counts.eventChangeRequests.pending,
    APPROVED: approved.totalElements,
    REJECTED: rejected.totalElements,
  };
}

/** One page of the review queue plus the tab counts, built from the per-status catalog queue. */
export async function fetchEventSubmissions(query: EventReviewListQuery, signal?: AbortSignal): Promise<ApiResponse<EventReviewRowDto[], EventReviewListMeta>> {
  const mine = query.assignee === "mine";
  const [counts, ...pages] = await Promise.all([
    fetchEventSubmissionTabCounts(signal),
    ...TAB_STATUSES[query.status].map((status) => listStatus(status, MAX_PAGE, mine, signal)),
  ]);
  const keyword = query.keyword.trim().toLowerCase();
  let items = pages.flatMap((page) => page.content);
  if (keyword) items = items.filter((item) => text(item.name).toLowerCase().includes(keyword) || item.eventId.toLowerCase().includes(keyword));
  if (query.assignee === "unassigned") items = items.filter((item) => !item.assignedAdminId);
  if (query.assignee === "others") items = items.filter((item) => item.assignedAdminId);
  const direction = query.direction === "desc" ? -1 : 1;
  const sortKey = (item: SubmissionSummaryDto) => query.sort === "eventName" ? text(item.name).toLowerCase() : query.sort === "organizerName" ? item.orgId : item.submittedAt ?? "";
  items.sort((a, b) => (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0) * direction);
  const total = items.length;
  const slice = items.slice((query.page - 1) * query.pageSize, query.page * query.pageSize);
  const details = await Promise.all(slice.map((item) => fetchDetail(item.eventId, signal).catch(() => null)));
  return {
    data: slice.map((item, index) => toRow(item, details[index])),
    meta: {
      total, page: query.page, page_size: query.pageSize, has_next: query.page * query.pageSize < total,
      counts_by_status: counts,
    },
  };
}

export async function fetchEventSubmission(eventId: string, signal?: AbortSignal): Promise<EventReviewDetailDto> {
  const detail = await fetchDetail(eventId, signal);
  const approval = detail.approval;
  const summary: SubmissionSummaryDto = { eventId: detail.id, orgId: detail.orgId, name: detail.name, approvalStatus: approval?.status ?? "PENDING", submittedAt: approval?.submittedAt ?? null, assignedAdminId: approval?.assignedAdminId ?? null };
  const seatMap = detail.seatMaps?.[0] ? toTemplate(detail.seatMaps[0]) : null;
  const zones = new Map([...(detail.customZones ?? []), ...(detail.seatMaps ?? []).flatMap((map) => map.zones)].map((zone) => [zone.id, zone.name]));
  const refund = detail.refundPolicy;
  const categoryName = text(detail.category);
  const actor = (id: string | null | undefined) => (id ? shortId(id) : null);
  const auditEntries: AuditEntry[] = [];
  const entry = (id: string, at: string | null | undefined, action: "CLAIMED" | "APPROVED" | "REJECTED", by: string | null | undefined, note: string | null = null) => {
    if (at) auditEntries.push({ id, occurredAt: at, actorName: actor(by), action, documentIds: [], supplementFields: [], rejectionReason: null, note });
  };
  entry("claimed", approval?.claimedAt, "CLAIMED", approval?.assignedAdminId);
  if (approval?.status === "APPROVED" || approval?.status === "REJECTED") {
    entry("decided", approval.reviewedAt, approval.status, approval.reviewedBy, approval.reviewNote ?? null);
  }
  auditEntries.sort((a, b) => (a.occurredAt < b.occurredAt ? 1 : -1));
  return {
    ...toRow(summary, detail),
    ...(categoryName ? { category_name: categoryName } : {}),
    audit_entries: auditEntries,
    organizer_status: "ACTIVE",
    sale_end_at: detail.saleEndAt,
    description_html: text(detail.description),
    rules_text: text(detail.rules),
    faqs: (detail.faqs ?? []).map((faq) => ({ question: text(faq.question), answer: text(faq.answer) })),
    sessions: (detail.sessions ?? []).map((session) => ({
      id: session.id, session_no: session.sessionNo, starts_at: session.startsAt, ends_at: session.endsAt,
      check_in_starts_at: session.checkinOpensAt ?? undefined, check_in_ends_at: session.checkinClosesAt ?? undefined, status: session.status,
    })),
    ticket_classes: (detail.ticketClasses ?? []).map((item) => toTicketClass(item, zones)),
    seat_map: seatMap
      ? {
          id: seatMap.id, name: seatMap.name,
          total_seats: seatMap.zones.reduce((sum, zone) => sum + (zone.type === "GA" ? zone.capacity ?? 0 : zone.seatCount), 0),
          zones: seatMap.zones.map((zone) => ({ id: zone.id, name: zone.name, capacity: zone.type === "GA" ? zone.capacity ?? 0 : zone.seatCount, color: zone.color })),
        }
      : null,
    seat_template: seatMap,
    refund_policy: refund?.type === "TIERED"
      ? { type: "TIME_BASED", tiers: (refund.tiers ?? []).map((tier) => ({ min_days_before: Math.round(tier.minHoursBeforeSession / 24), refund_percent: tier.refundRateBp / 100 })) }
      : { type: "NO_REFUND" },
    vouchers: [],
    fee_rate: { rate_percent: (detail.feeRateBp ?? 0) / 100, source: detail.feeSource === "EVENT_OVERRIDE" ? "EVENT" : detail.feeSource === "ORGANIZATION_OVERRIDE" ? "ORGANIZER" : "DEFAULT" },
    review_note: approval?.reviewNote ?? null,
  };
}

export async function decideEventSubmission(eventId: string, decision: ApplicationDecision): Promise<void> {
  const path = `${BASE}/${encodeURIComponent(eventId)}`;
  const json = { "Content-Type": "application/json" };
  switch (decision.kind) {
    case "claim": await apiRequest<unknown>(`${path}/claim`, { method: "POST" }); return;
    case "release": await apiRequest<unknown>(`${path}/release`, { method: "POST" }); return;
    case "approve": await apiRequest<unknown>(`${path}/approve`, { method: "POST", headers: json, body: JSON.stringify({}) }); return;
    case "reject": {
      const reason = [decision.reasonLabel, decision.note].map((part) => part.trim()).filter(Boolean).join(": ");
      await apiRequest<unknown>(`${path}/reject`, { method: "POST", headers: json, body: JSON.stringify({ reason }) });
      return;
    }
    default: throw new ApiError("CLIENT_CATALOG_REVIEW_UNSUPPORTED", "Supplement requests are not supported for events", 400);
  }
}
