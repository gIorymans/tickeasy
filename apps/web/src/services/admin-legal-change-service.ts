import { API_PATHS } from "@/config/api";
import { isApiError } from "@/lib/api/api-error";
import type { SpringPageDto } from "@/lib/api/types";
import { identityDataRequest } from "@/lib/identity/client";
import type {
  AdminLegalChangeDetailDto,
  AdminLegalChangeSummaryDto,
  AdminReviewer,
  AdminReviewerDto,
  LegalChangeDetail,
  LegalChangeRow,
  LegalChangeStatus,
  LegalChangeStatusDto,
  LegalChangeSupplementField,
  OrganizerApplicationRejectionReason,
} from "@/types/admin";
import type { AssigneeFilter } from "./admin-organizer-application-service";

export type { AssigneeFilter };

export const LEGAL_CHANGE_QUEUE_TABS: readonly LegalChangeStatus[] = [
  "SUBMITTED",
  "REVIEWING",
  "NEEDS_INFO",
  "APPROVED",
  "REJECTED",
];

/**
 * Identity sorts the queue by submission time only; `slaDueAt` is the submission time plus a fixed
 * number of business days, so both keys give the same order.
 */
export type LegalChangeSortKey = "slaDueAt" | "submittedAt";

/** Filters shared by the queue page and its tab counts. */
export interface LegalChangeListFilters {
  keyword: string;
  /** Local date `YYYY-MM-DD` (Vietnam time), inclusive. */
  fromDate?: string | null;
  /** Local date `YYYY-MM-DD` (Vietnam time), inclusive. */
  toDate?: string | null;
  assignee?: AssigneeFilter | null;
}

export interface LegalChangeListQuery extends LegalChangeListFilters {
  status: LegalChangeStatus;
  sort: LegalChangeSortKey;
  direction: "asc" | "desc";
  /** 1-based, as in the URL. */
  page: number;
  pageSize: number;
}

export interface LegalChangePage {
  rows: LegalChangeRow[];
  total: number;
}

/** A review decision; the kind picks the endpoint under `/{changeRequestId}`. */
export type LegalChangeDecision =
  | { kind: "claim" }
  | { kind: "release" }
  | { kind: "approve" }
  | { kind: "requestInfo"; fields: LegalChangeSupplementField[]; note: string }
  | { kind: "reject"; reason: OrganizerApplicationRejectionReason; note: string };

const STATUS_FROM_DTO: Record<LegalChangeStatusDto, LegalChangeStatus> = {
  PENDING: "SUBMITTED",
  REVIEWING: "REVIEWING",
  NEED_INFO: "NEEDS_INFO",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
};

const STATUS_TO_DTO: Record<LegalChangeStatus, LegalChangeStatusDto> = {
  SUBMITTED: "PENDING",
  REVIEWING: "REVIEWING",
  NEEDS_INFO: "NEED_INFO",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
};

const ASSIGNEE_PARAM: Record<Exclude<AssigneeFilter, "all">, string> = {
  mine: "MINE",
  others: "OTHERS",
  unassigned: "UNASSIGNED",
};

const DECISION_PATH: Record<LegalChangeDecision["kind"], string> = {
  claim: "claim",
  release: "release",
  approve: "approve",
  requestInfo: "supplement-requests",
  reject: "rejections",
};

const DAY_MS = 86_400_000;

/** Start of a Vietnam calendar day (UTC+7 all year) as a UTC instant. */
function vietnamDayStart(localDate: string): Date {
  return new Date(`${localDate}T00:00:00+07:00`);
}

function toReviewer(dto: AdminReviewerDto | null): AdminReviewer | null {
  return dto ? { accountId: dto.accountId, name: dto.name ?? dto.accountId } : null;
}

function toRow(dto: AdminLegalChangeSummaryDto): LegalChangeRow {
  return {
    id: dto.id,
    status: STATUS_FROM_DTO[dto.status],
    changeType: dto.changeType,
    changedFields: dto.changedFields,
    organizationId: dto.organizationId,
    legalName: dto.legalName ?? dto.displayName ?? dto.organizationId,
    displayName: dto.displayName,
    taxCode: dto.taxCode,
    requester: toReviewer(dto.requester),
    submittedAt: dto.submittedAt,
    slaDueAt: dto.slaDueAt,
    assignee: toReviewer(dto.assignee),
    lastReviewer: toReviewer(dto.lastReviewer),
    supplementDeadlineAt: dto.supplementDeadlineAt,
  };
}

function toDetail(dto: AdminLegalChangeDetailDto): LegalChangeDetail {
  const requester = dto.requester;
  return {
    id: dto.id,
    status: STATUS_FROM_DTO[dto.status],
    changeType: dto.changeType,
    changedFields: dto.changedFields,
    organizationId: dto.organization.id,
    legalName: dto.current.legalName ?? dto.organization.displayName ?? dto.organization.id,
    displayName: dto.organization.displayName,
    taxCode: dto.current.taxCode,
    requester: requester
      ? { accountId: requester.accountId, name: requester.fullName ?? requester.displayName ?? requester.email }
      : null,
    submittedAt: dto.submittedAt,
    slaDueAt: dto.slaDueAt,
    assignee: toReviewer(dto.assignee),
    lastReviewer: toReviewer(dto.lastReviewer),
    supplementDeadlineAt: dto.supplementDeadlineAt,
    organization: dto.organization,
    requesterAccount: requester,
    current: dto.current,
    proposed: dto.proposed,
    reason: dto.reason,
    documentTypes: dto.documentTypes,
    supplementFields: dto.supplementFields ?? [],
    note: dto.note,
    rejectionReason: dto.rejectionReason,
    reviewedAt: dto.reviewedAt,
  };
}

/** Query string of the filters every queue request shares. */
function filterParams(filters: LegalChangeListFilters): URLSearchParams {
  const params = new URLSearchParams();
  const keyword = filters.keyword.trim();
  if (keyword) params.set("q", keyword);
  if (filters.fromDate) params.set("submittedFrom", vietnamDayStart(filters.fromDate).toISOString());
  if (filters.toDate) {
    // The upper bound is exclusive, so the whole "to" day is included.
    params.set("submittedTo", new Date(vietnamDayStart(filters.toDate).getTime() + DAY_MS).toISOString());
  }
  if (filters.assignee && filters.assignee !== "all") params.set("assignee", ASSIGNEE_PARAM[filters.assignee]);
  return params;
}

/**
 * One page of the legal change queue.
 * @throws ApiError when the call failed
 */
export async function fetchLegalChanges(query: LegalChangeListQuery, signal?: AbortSignal): Promise<LegalChangePage> {
  const params = filterParams(query);
  params.set("status", STATUS_TO_DTO[query.status]);
  params.set("sort", `${query.direction === "desc" ? "-" : ""}submittedAt`);
  params.set("page", String(Math.max(0, query.page - 1)));
  params.set("size", String(query.pageSize));
  const page = await identityDataRequest<SpringPageDto<AdminLegalChangeSummaryDto>>(
    `${API_PATHS.adminLegalChanges}?${params}`,
    { signal },
  );
  return { rows: page.content.map(toRow), total: page.totalElements };
}

/**
 * Number of requests per queue tab under the same filters. Identity has no count endpoint for the
 * queue, so each tab asks for a one-row page and reads its total.
 * @throws ApiError when any of the calls failed
 */
export async function fetchLegalChangeCounts(
  filters: LegalChangeListFilters,
  signal?: AbortSignal,
): Promise<Record<LegalChangeStatus, number>> {
  const totals = await Promise.all(
    LEGAL_CHANGE_QUEUE_TABS.map(async (tab) => {
      const params = filterParams(filters);
      params.set("status", STATUS_TO_DTO[tab]);
      params.set("size", "1");
      const page = await identityDataRequest<SpringPageDto<AdminLegalChangeSummaryDto>>(
        `${API_PATHS.adminLegalChanges}?${params}`,
        { signal },
      );
      return [tab, page.totalElements] as const;
    }),
  );
  return Object.fromEntries(totals) as Record<LegalChangeStatus, number>;
}

/**
 * One legal change request, or null when it does not exist (closure requests are not found here).
 * @throws ApiError when the call failed for another reason
 */
export async function fetchLegalChange(id: string, signal?: AbortSignal): Promise<LegalChangeDetail | null> {
  try {
    const dto = await identityDataRequest<AdminLegalChangeDetailDto>(
      `${API_PATHS.adminLegalChanges}/${encodeURIComponent(id)}`,
      { signal },
    );
    return toDetail(dto);
  } catch (error) {
    if (isApiError(error) && (error.code === "ADMIN_ORG_CHANGE_NOT_FOUND" || error.status === 404)) return null;
    throw error;
  }
}

/**
 * Records one review decision and returns the request as it now stands.
 * @throws ApiError with an `ADMIN_ORG_CHANGE_*` code when Identity refuses the decision
 */
export async function decideLegalChange(id: string, decision: LegalChangeDecision): Promise<LegalChangeRow> {
  let body: string | undefined;
  if (decision.kind === "requestInfo") body = JSON.stringify({ fields: decision.fields, note: decision.note });
  if (decision.kind === "reject") body = JSON.stringify({ reason: decision.reason, note: decision.note });
  const dto = await identityDataRequest<AdminLegalChangeSummaryDto>(
    `${API_PATHS.adminLegalChanges}/${encodeURIComponent(id)}/${DECISION_PATH[decision.kind]}`,
    { method: "POST", body },
  );
  return toRow(dto);
}
