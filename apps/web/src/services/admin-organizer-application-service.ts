import { API_PATHS } from "@/config/api";
import { isApiError } from "@/lib/api/api-error";
import type { SpringPageDto } from "@/lib/api/types";
import { identityDataRequest } from "@/lib/identity/client";
import type {
  AdminOrganizerApplicationDetailDto,
  AdminOrganizerApplicationSummaryDto,
  AdminReviewer,
  AdminReviewerDto,
  OrganizationType,
  OrganizerApplicationDetail,
  OrganizerApplicationRejectionReason,
  OrganizerApplicationRow,
  OrganizerApplicationStatusDto,
  OrganizerApplicationSupplementField,
} from "@/types/admin";

/** Queue tabs: every status except DRAFT, which staff never see. */
export type ApplicationQueueTab = OrganizerApplicationRow["status"];

export const APPLICATION_QUEUE_TABS: readonly ApplicationQueueTab[] = [
  "SUBMITTED",
  "REVIEWING",
  "NEEDS_INFO",
  "APPROVED",
  "REJECTED",
  "EXPIRED",
];

export type AssigneeFilter = "all" | "mine" | "others" | "unassigned";

/** `slaDueAt` is `submittedAt` plus a fixed number of business days, so both sort the same way. */
export type ApplicationSortKey = "slaDueAt" | "submittedAt" | "legalName";

/** Filters shared by the queue page and its tab counts. */
export interface ApplicationListFilters {
  keyword: string;
  type: OrganizationType | null;
  /** Local date `YYYY-MM-DD` (Vietnam time), inclusive. */
  fromDate?: string | null;
  /** Local date `YYYY-MM-DD` (Vietnam time), inclusive. */
  toDate?: string | null;
  assignee?: AssigneeFilter | null;
}

export interface ApplicationListQuery extends ApplicationListFilters {
  status: ApplicationQueueTab;
  sort: ApplicationSortKey;
  direction: "asc" | "desc";
  /** 1-based, as in the URL. */
  page: number;
  pageSize: number;
}

export interface ApplicationPage {
  rows: OrganizerApplicationRow[];
  total: number;
}

/** A review decision; the kind picks the endpoint under `/{applicationId}`. */
export type OrganizerApplicationDecision =
  | { kind: "claim" }
  | { kind: "release" }
  | { kind: "approve" }
  | { kind: "requestInfo"; fields: OrganizerApplicationSupplementField[]; note: string }
  | { kind: "reject"; reason: OrganizerApplicationRejectionReason; note: string };

const STATUS_FROM_DTO: Record<OrganizerApplicationStatusDto, ApplicationQueueTab> = {
  PENDING: "SUBMITTED",
  REVIEWING: "REVIEWING",
  NEED_INFO: "NEEDS_INFO",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  EXPIRED: "EXPIRED",
};

const STATUS_TO_DTO: Record<ApplicationQueueTab, OrganizerApplicationStatusDto> = {
  SUBMITTED: "PENDING",
  REVIEWING: "REVIEWING",
  NEEDS_INFO: "NEED_INFO",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  EXPIRED: "EXPIRED",
};

const SORT_PARAM: Record<ApplicationSortKey, string> = {
  slaDueAt: "submittedAt",
  submittedAt: "submittedAt",
  legalName: "legalName",
};

const ASSIGNEE_PARAM: Record<Exclude<AssigneeFilter, "all">, string> = {
  mine: "MINE",
  others: "OTHERS",
  unassigned: "UNASSIGNED",
};

const DECISION_PATH: Record<OrganizerApplicationDecision["kind"], string> = {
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

function toRow(dto: AdminOrganizerApplicationSummaryDto): OrganizerApplicationRow {
  const status = STATUS_FROM_DTO[dto.status];
  const isOpen = status === "SUBMITTED" || status === "REVIEWING";
  return {
    id: dto.id,
    status,
    orgType: dto.orgType,
    legalName: dto.legalName ?? dto.displayName ?? dto.id,
    displayName: dto.displayName,
    taxCode: dto.taxCode,
    contactEmail: dto.contactEmail,
    submittedAt: dto.submittedAt,
    slaDueAt: dto.slaDueAt,
    assignee: toReviewer(dto.assignee),
    lastReviewer: toReviewer(dto.lastReviewer),
    // Only a supplement request leaves a reviewer on an application that is still open.
    isResubmission: isOpen && dto.lastReviewer !== null,
    supplementDeadlineAt: dto.supplementDeadlineAt,
  };
}

function toDetail(dto: AdminOrganizerApplicationDetailDto): OrganizerApplicationDetail {
  const row = toRow({
    id: dto.id,
    status: dto.status,
    orgType: dto.orgType,
    legalName: dto.legalName,
    displayName: dto.displayName,
    taxCode: dto.taxCode,
    contactEmail: dto.contactEmail,
    submittedAt: dto.submittedAt,
    slaDueAt: dto.slaDueAt,
    overdue: dto.overdue,
    assignee: dto.assignee,
    claimedAt: dto.claimedAt,
    lastReviewer: dto.lastReviewer,
    supplementDeadlineAt: dto.supplementDeadlineAt,
    updatedAt: dto.updatedAt,
  });
  return {
    ...row,
    description: dto.description,
    logoUrl: dto.logoUrl ?? null,
    address: dto.address,
    cityCode: dto.cityCode,
    legalRepresentativeName: dto.legalRepresentativeName,
    idCardNumber: dto.idCardNumber,
    bankName: dto.bankName,
    bankAccountNo: dto.bankAccountNo,
    bankAccountHolder: dto.bankAccountHolder,
    contactPhone: dto.contactPhone,
    contractVersion: dto.contractVersion,
    contractAcceptedAt: dto.contractAcceptedAt,
    applicant: dto.applicant,
    supplementFields: dto.supplementFields ?? [],
    verificationNote: dto.verificationNote,
    rejectionReason: dto.rejectionReason,
    lastReviewedAt: dto.lastReviewedAt,
  };
}

/** Query string of the filters every queue request shares. */
function filterParams(filters: ApplicationListFilters): URLSearchParams {
  const params = new URLSearchParams();
  const keyword = filters.keyword.trim();
  if (keyword) params.set("q", keyword);
  if (filters.type) params.set("orgType", filters.type);
  if (filters.fromDate) params.set("submittedFrom", vietnamDayStart(filters.fromDate).toISOString());
  if (filters.toDate) {
    // The upper bound is exclusive, so the whole "to" day is included.
    params.set("submittedTo", new Date(vietnamDayStart(filters.toDate).getTime() + DAY_MS).toISOString());
  }
  if (filters.assignee && filters.assignee !== "all") params.set("assignee", ASSIGNEE_PARAM[filters.assignee]);
  return params;
}

/**
 * One page of the organizer application queue.
 * @throws ApiError when the call failed
 */
export async function fetchOrganizerApplications(
  query: ApplicationListQuery,
  signal?: AbortSignal,
): Promise<ApplicationPage> {
  const params = filterParams(query);
  params.set("status", STATUS_TO_DTO[query.status]);
  params.set("sort", `${query.direction === "desc" ? "-" : ""}${SORT_PARAM[query.sort]}`);
  params.set("page", String(Math.max(0, query.page - 1)));
  params.set("size", String(query.pageSize));
  const page = await identityDataRequest<SpringPageDto<AdminOrganizerApplicationSummaryDto>>(
    `${API_PATHS.adminOrganizerApplications}?${params}`,
    { signal },
  );
  return { rows: page.content.map(toRow), total: page.totalElements };
}

/**
 * Number of applications per queue tab under the same filters. Identity has no count endpoint for
 * the queue, so each tab asks for a one-row page and reads its total.
 * @throws ApiError when any of the calls failed
 */
export async function fetchOrganizerApplicationCounts(
  filters: ApplicationListFilters,
  signal?: AbortSignal,
): Promise<Record<ApplicationQueueTab, number>> {
  const totals = await Promise.all(
    APPLICATION_QUEUE_TABS.map(async (tab) => {
      const params = filterParams(filters);
      params.set("status", STATUS_TO_DTO[tab]);
      params.set("size", "1");
      const page = await identityDataRequest<SpringPageDto<AdminOrganizerApplicationSummaryDto>>(
        `${API_PATHS.adminOrganizerApplications}?${params}`,
        { signal },
      );
      return [tab, page.totalElements] as const;
    }),
  );
  return Object.fromEntries(totals) as Record<ApplicationQueueTab, number>;
}

/**
 * One submitted application, or null when it does not exist or is still a draft.
 * @throws ApiError when the call failed for another reason
 */
export async function fetchOrganizerApplication(
  id: string,
  signal?: AbortSignal,
): Promise<OrganizerApplicationDetail | null> {
  try {
    const dto = await identityDataRequest<AdminOrganizerApplicationDetailDto>(
      `${API_PATHS.adminOrganizerApplications}/${encodeURIComponent(id)}`,
      { signal },
    );
    return toDetail(dto);
  } catch (error) {
    if (isApiError(error) && (error.code === "ADMIN_ORG_APP_NOT_FOUND" || error.status === 404)) return null;
    throw error;
  }
}

/**
 * Records one review decision and returns the application as it now stands.
 * @throws ApiError with an `ADMIN_ORG_APP_*` code when Identity refuses the decision
 */
export async function decideOrganizerApplication(
  id: string,
  decision: OrganizerApplicationDecision,
): Promise<OrganizerApplicationRow> {
  let body: string | undefined;
  if (decision.kind === "requestInfo") body = JSON.stringify({ fields: decision.fields, note: decision.note });
  if (decision.kind === "reject") body = JSON.stringify({ reason: decision.reason, note: decision.note });
  const dto = await identityDataRequest<AdminOrganizerApplicationSummaryDto>(
    `${API_PATHS.adminOrganizerApplications}/${encodeURIComponent(id)}/${DECISION_PATH[decision.kind]}`,
    { method: "POST", body },
  );
  return toRow(dto);
}
