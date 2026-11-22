import { API_PATHS, isMockApiDomain } from "@/config/api";
import { API_ERROR_CODES, ApiError, isApiError } from "@/lib/api/api-error";
import { identityDataRequest } from "@/lib/identity/client";
import {
  mockGetUser,
  mockListUsers,
  mockLockUser,
  mockUnlockUser,
  type UserListPayload,
  type UserListQuery,
} from "@/mocks/admin-users.mock";
import type {
  AdminAccountDetailApiDto,
  AdminAccountListApiDto,
  AdminAccountMembershipApiDto,
  AdminAccountSummaryApiDto,
  UserDetailDto,
  UserMembershipDto,
  UserRowDto,
  UserStatus,
} from "@/types/admin";
import type { OrgRoleCode } from "@/types/organization";

export type { UserListPayload, UserListQuery };

const ROLE_CODES: readonly OrgRoleCode[] = ["ORG_MANAGER", "EVENT_MANAGER", "CHECKIN_STAFF"];
const NOT_FOUND_CODE = "ADMIN_ACCOUNT_NOT_FOUND";

function invalidResponse(): ApiError {
  return new ApiError(API_ERROR_CODES.invalidResponse, "Unexpected account payload", 502);
}

function toRole(code: string): OrgRoleCode {
  const role = ROLE_CODES.find((item) => item === code);
  if (!role) throw invalidResponse();
  return role;
}

/** Deleted accounts are never listed; reading one by id is refused by Identity first. */
function toStatus(status: AdminAccountSummaryApiDto["status"]): UserStatus {
  if (status === "DELETED") throw invalidResponse();
  return status;
}

function toMembership(dto: AdminAccountMembershipApiDto | null): UserMembershipDto | null {
  if (!dto) return null;
  return {
    organization_id: dto.organizationId,
    organization_name: dto.organizationName ?? "",
    organization_status: dto.organizationStatus,
    role: toRole(dto.role),
    is_representative: dto.isRepresentative,
    joined_at: dto.joinedAt,
    is_active: dto.isActive,
  };
}

function toRow(dto: AdminAccountSummaryApiDto): UserRowDto {
  return {
    id: dto.id,
    email: dto.email,
    display_name: dto.displayName,
    full_name: dto.fullName,
    sign_in_methods: dto.signInMethods,
    membership: toMembership(dto.membership),
    is_platform_admin: dto.isPlatformAdmin,
    status: toStatus(dto.status),
    created_at: dto.createdAt,
  };
}

function toDetail(dto: AdminAccountDetailApiDto): UserDetailDto {
  return {
    ...toRow(dto),
    phone: dto.phone,
    terms_accepted_at: dto.termsAcceptedAt,
    order_count: dto.orderCount,
    valid_ticket_count: dto.validTicketCount,
    // Identity answers newest first, the screens expect oldest first.
    status_history: [...dto.statusHistory].reverse().map((change) => ({
      id: change.id,
      action: change.action,
      reason: change.reason,
      occurred_at: change.occurredAt,
      actor: {
        account_id: change.actor?.accountId ?? "",
        name: change.actor?.name ?? change.actor?.accountId ?? "",
      },
    })),
  };
}

function detailPath(id: string): string {
  return `${API_PATHS.adminAccounts}/${encodeURIComponent(id)}`;
}

/**
 * One page of accounts in one status tab, with the per-status counts of the same search.
 * @throws ApiError 403 `IDENTITY_PLATFORM_STAFF_REQUIRED` or another failure
 */
export async function fetchUsers(query: UserListQuery, signal?: AbortSignal): Promise<UserListPayload> {
  if (isMockApiDomain("admin-accounts")) return (await mockListUsers(query, signal)).data;
  const params = new URLSearchParams({
    status: query.status,
    sort: `${query.direction === "asc" ? "" : "-"}${query.sort ?? "createdAt"}`,
    page: String(Math.max(0, (query.page ?? 1) - 1)),
    size: String(query.pageSize ?? 25),
  });
  const keyword = query.keyword?.trim();
  if (keyword) params.set("q", keyword);
  const dto = await identityDataRequest<AdminAccountListApiDto>(`${API_PATHS.adminAccounts}?${params}`, { signal });
  return {
    items: dto.content.map(toRow),
    meta: {
      total: dto.totalElements,
      counts_by_status: {
        ACTIVE: dto.countsByStatus.ACTIVE ?? 0,
        LOCKED: dto.countsByStatus.LOCKED ?? 0,
        INACTIVE: dto.countsByStatus.INACTIVE ?? 0,
      },
    },
  };
}

/**
 * Full account record, or null when it does not exist.
 * @throws ApiError for any other failure
 */
export async function fetchUser(id: string, signal?: AbortSignal): Promise<UserDetailDto | null> {
  if (isMockApiDomain("admin-accounts")) return (await mockGetUser(id, signal)).data;
  try {
    return toDetail(await identityDataRequest<AdminAccountDetailApiDto>(detailPath(id), { signal }));
  } catch (error) {
    // A malformed id is answered 400 by the path conversion; both mean there is no such record.
    if (isApiError(error) && (error.code === NOT_FOUND_CODE || error.status === 404 || error.status === 400)) {
      return null;
    }
    throw error;
  }
}

/**
 * Locks an active account and revokes its sessions.
 * @throws ApiError 409 when the account cannot be locked in its state, 400 `ADMIN_ACCOUNT_REASON_INVALID`
 */
export async function lockUser(id: string, reason: string): Promise<UserDetailDto> {
  if (isMockApiDomain("admin-accounts")) return (await mockLockUser(id, reason)).data;
  const dto = await identityDataRequest<AdminAccountDetailApiDto>(`${detailPath(id)}/lock`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
  return toDetail(dto);
}

/** @throws ApiError 409 when the account is not locked, 400 `ADMIN_ACCOUNT_REASON_INVALID` */
export async function unlockUser(id: string, reason: string): Promise<UserDetailDto> {
  if (isMockApiDomain("admin-accounts")) return (await mockUnlockUser(id, reason)).data;
  const dto = await identityDataRequest<AdminAccountDetailApiDto>(`${detailPath(id)}/unlock`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
  return toDetail(dto);
}
