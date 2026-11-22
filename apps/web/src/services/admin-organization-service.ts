import { API_PATHS, isMockApiDomain } from "@/config/api";
import { API_ERROR_CODES, ApiError, isApiError } from "@/lib/api/api-error";
import type { SpringPageDto } from "@/lib/api/types";
import { identityDataRequest } from "@/lib/identity/client";
import {
  mockGetOrganization,
  mockListOrganizations,
  mockReassignRepresentative,
  mockRemoveDisplayContent,
  mockSuspendOrganization,
  mockUnsuspendOrganization,
  type OrganizationListQuery,
} from "@/mocks/admin-organizations.mock";
import type {
  AdminActorDto,
  AdminOrganizationDetailApiDto,
  AdminOrganizationPersonApiDto,
  AdminOrganizationSuspensionApiDto,
  AdminOrganizationSummaryApiDto,
  OrganizationDetailDto,
  OrganizationDisplayField,
  OrganizationMemberDto,
  OrganizationRepresentativeDto,
  OrganizationRowDto,
  OrganizationSalesSyncDto,
  OrganizationStatusChangeDto,
  OrganizationTabStatus,
} from "@/types/admin";
import type { OrgRoleCode } from "@/types/organization";

export type { OrganizationListQuery };

export interface OrganizationPage {
  items: OrganizationRowDto[];
  total: number;
}

const ROLE_CODES: readonly OrgRoleCode[] = ["ORG_MANAGER", "EVENT_MANAGER", "CHECKIN_STAFF"];
const NOT_FOUND_CODE = "ADMIN_ORG_NOT_FOUND";
const TAB_STATUSES: readonly OrganizationTabStatus[] = ["ACTIVE", "SUSPENDED"];

function invalidResponse(): ApiError {
  return new ApiError(API_ERROR_CODES.invalidResponse, "Unexpected organization payload", 502);
}

function toRole(code: string): OrgRoleCode {
  const role = ROLE_CODES.find((item) => item === code);
  if (!role) throw invalidResponse();
  return role;
}

function toActor(person: AdminOrganizationPersonApiDto | null): AdminActorDto {
  return person ? { account_id: person.accountId, name: person.name ?? person.email ?? person.accountId } : { account_id: "", name: "" };
}

function toRepresentative(person: AdminOrganizationPersonApiDto | null): OrganizationRepresentativeDto | null {
  if (!person) return null;
  return { account_id: person.accountId, name: person.name ?? person.email ?? person.accountId, email: person.email ?? "" };
}

function toRow(dto: AdminOrganizationSummaryApiDto): OrganizationRowDto {
  return {
    id: dto.id,
    legal_name: dto.legalName,
    display_name: dto.displayName ?? dto.legalName,
    tax_code: dto.taxCode,
    org_type: dto.orgType,
    representative: toRepresentative(dto.representative),
    // Catalog and Payment figures are not part of the Identity response.
    on_sale_event_count: null,
    fee_rate_bp: dto.feeRateBp,
    unpaid_debt_amount: null,
    status: dto.status,
    created_at: dto.createdAt,
  };
}

function toSalesSync(
  status: "PENDING" | "CONFIRMED" | null,
  count: number | null,
): OrganizationSalesSyncDto | null {
  return status ? { status, event_count: count } : null;
}

/** One suspension is a SUSPEND entry and, once lifted, an UNSUSPEND entry; oldest first like the mock. */
function toStatusHistory(suspensions: AdminOrganizationSuspensionApiDto[]): OrganizationStatusChangeDto[] {
  const changes = suspensions.flatMap((item): OrganizationStatusChangeDto[] => {
    const suspend: OrganizationStatusChangeDto = {
      id: `${item.suspensionId}:suspend`,
      action: "SUSPEND",
      reason: item.reason,
      occurred_at: item.suspendedAt,
      actor: toActor(item.suspendedBy),
      sales_sync: toSalesSync(item.salesPauseStatus, item.salesPausedEventCount),
    };
    if (!item.liftedAt) return [suspend];
    return [
      suspend,
      {
        id: `${item.suspensionId}:unsuspend`,
        action: "UNSUSPEND",
        reason: item.liftedReason ?? "",
        occurred_at: item.liftedAt,
        actor: toActor(item.liftedBy),
        sales_sync: toSalesSync(item.salesResumeStatus, item.salesResumedEventCount),
      },
    ];
  });
  return changes.sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
}

function toMember(dto: AdminOrganizationDetailApiDto["members"][number]): OrganizationMemberDto {
  return {
    account_id: dto.accountId,
    name: dto.name ?? dto.email ?? dto.accountId,
    email: dto.email ?? "",
    role: toRole(dto.roleCode),
    is_representative: dto.representative,
    joined_at: dto.joinedAt,
  };
}

function toDetail(dto: AdminOrganizationDetailApiDto): OrganizationDetailDto {
  return {
    ...toRow(dto),
    address: dto.address,
    contact_email: dto.contactEmail,
    contact_phone: dto.contactPhone,
    logo_url: dto.logoUrl,
    description: dto.description,
    payout_account: dto.payoutAccount
      ? {
          bank_name: dto.payoutAccount.bankName,
          account_number: dto.payoutAccount.accountNumber,
          account_holder: dto.payoutAccount.accountHolder ?? "",
        }
      : null,
    verified_at: dto.verifiedAt,
    members: dto.members.map(toMember),
    // Events, settlements and debts live in Catalog, Analytics and Payment.
    events: null,
    settlements: null,
    debts: null,
    fee_rate_note: dto.feeRateNote,
    fee_rate_updated_at: dto.feeRateUpdatedAt,
    fee_rate_updated_by: dto.feeRateUpdatedBy ? toActor(dto.feeRateUpdatedBy) : null,
    default_fee_rate_bp: null,
    status_history: toStatusHistory(dto.suspensions),
    display_removals: dto.contentRemovals.map((item) => ({
      id: item.id,
      field: item.field,
      reason: item.reason,
      occurred_at: item.removedAt,
      actor: toActor(item.actor),
    })),
  };
}

function sortParam(query: OrganizationListQuery): string {
  // Debt and on-sale sorts need other services; only Identity's own columns can be sorted.
  const key = query.sort === "createdAt" ? "createdAt" : "legalName";
  return `${query.direction === "desc" ? "-" : ""}${key}`;
}

function detailPath(id: string): string {
  return `${API_PATHS.adminOrganizations}/${encodeURIComponent(id)}`;
}

/**
 * One page of approved organizations in one status tab.
 * @throws ApiError 403 `IDENTITY_PLATFORM_STAFF_REQUIRED` or another failure
 */
export async function fetchOrganizations(query: OrganizationListQuery, signal?: AbortSignal): Promise<OrganizationPage> {
  if (isMockApiDomain("admin-organizations")) {
    const { data } = await mockListOrganizations(query, signal);
    return { items: data.items, total: data.meta.total };
  }
  const params = new URLSearchParams({
    status: query.status,
    sort: sortParam(query),
    page: String(Math.max(0, (query.page ?? 1) - 1)),
    size: String(query.pageSize ?? 25),
  });
  const keyword = query.keyword?.trim();
  if (keyword) params.set("q", keyword);
  const page = await identityDataRequest<SpringPageDto<AdminOrganizationSummaryApiDto>>(
    `${API_PATHS.adminOrganizations}?${params}`,
    { signal },
  );
  return { items: page.content.map(toRow), total: page.totalElements };
}

/**
 * Organizations per status tab under the search term. Identity has no count endpoint, so each tab
 * asks for a one-row page and reads its total.
 */
export async function fetchOrganizationCounts(
  keyword: string,
  signal?: AbortSignal,
): Promise<Record<OrganizationTabStatus, number>> {
  if (isMockApiDomain("admin-organizations")) {
    const { data } = await mockListOrganizations({ status: "ACTIVE", keyword, pageSize: 1 }, signal);
    return data.meta.counts_by_status;
  }
  const totals = await Promise.all(
    TAB_STATUSES.map(async (status) => {
      const params = new URLSearchParams({ status, page: "0", size: "1" });
      const term = keyword.trim();
      if (term) params.set("q", term);
      const page = await identityDataRequest<SpringPageDto<AdminOrganizationSummaryApiDto>>(
        `${API_PATHS.adminOrganizations}?${params}`,
        { signal },
      );
      return [status, page.totalElements] as const;
    }),
  );
  return { ACTIVE: totals[0][1], SUSPENDED: totals[1][1] };
}

/**
 * Full organization record, or null when it does not exist.
 * @throws ApiError for any other failure
 */
export async function fetchOrganization(id: string, signal?: AbortSignal): Promise<OrganizationDetailDto | null> {
  if (isMockApiDomain("admin-organizations")) return (await mockGetOrganization(id, signal)).data;
  try {
    return toDetail(await identityDataRequest<AdminOrganizationDetailApiDto>(detailPath(id), { signal }));
  } catch (error) {
    // A malformed id is answered 400 by the path conversion; both mean there is no such record.
    if (isApiError(error) && (error.code === NOT_FOUND_CODE || error.status === 404 || error.status === 400)) {
      return null;
    }
    throw error;
  }
}

async function post(id: string, action: string, body: object): Promise<OrganizationDetailDto> {
  const dto = await identityDataRequest<AdminOrganizationDetailApiDto>(`${detailPath(id)}/${action}`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  return toDetail(dto);
}

/**
 * Suspends an organization; Catalog pauses its events on sale afterwards.
 * @throws ApiError 409 `ADMIN_ORG_ALREADY_SUSPENDED` or `ADMIN_ORG_STATUS_INVALID`, 400 `ADMIN_ORG_REASON_INVALID`
 */
export async function suspendOrganization(id: string, reason: string): Promise<OrganizationDetailDto> {
  if (isMockApiDomain("admin-organizations")) return (await mockSuspendOrganization(id, reason)).data;
  return post(id, "suspend", { reason });
}

/** @throws ApiError 409 `ADMIN_ORG_NOT_SUSPENDED` or `ADMIN_ORG_STATUS_INVALID`, 400 `ADMIN_ORG_REASON_INVALID` */
export async function reactivateOrganization(id: string, reason: string): Promise<OrganizationDetailDto> {
  if (isMockApiDomain("admin-organizations")) return (await mockUnsuspendOrganization(id, reason)).data;
  return post(id, "reactivate", { reason });
}

/** @throws ApiError 409 `ADMIN_ORG_REPRESENTATIVE_NOT_ELIGIBLE` or `ADMIN_ORG_REPRESENTATIVE_UNCHANGED` */
export async function reassignRepresentative(
  id: string,
  accountId: string,
  note: string,
): Promise<OrganizationDetailDto> {
  if (isMockApiDomain("admin-organizations")) return (await mockReassignRepresentative(id, accountId, note)).data;
  const dto = await identityDataRequest<AdminOrganizationDetailApiDto>(`${detailPath(id)}/representative`, {
    method: "PUT",
    body: JSON.stringify({ accountId, note }),
  });
  return toDetail(dto);
}

/** @throws ApiError 409 `ADMIN_ORG_CONTENT_NOTHING_TO_REMOVE`, 400 `ADMIN_ORG_CONTENT_REASON_INVALID` */
export async function removeDisplayContent(
  id: string,
  field: OrganizationDisplayField,
  reason: string,
): Promise<OrganizationDetailDto> {
  if (isMockApiDomain("admin-organizations")) return (await mockRemoveDisplayContent(id, field, reason)).data;
  return post(id, "content-removals", { field, reason });
}
