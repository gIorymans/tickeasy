import { API_PATHS } from "@/config/api";
import { IDENTITY_API_PATHS } from "@/config/identity";
import { ApiError } from "@/lib/api/api-error";
import { identityDataRequest } from "@/lib/identity/client";
import { inviteStaffSchema } from "@/lib/organization/staff";
import { fetchOrgEventLedger } from "@/services/org-event-service";
import type { OrgRoleCode } from "@/types/organization";
import type { OrgInvitation, OrgInvitationStatus, OrgStaffData, OrgStaffMember, StaffCommand } from "@/types/org-staff";

/** Assigning members to one event is served by Identity at `${orgEvents}/{eventId}/staff`. */
export const IS_STAFF_ASSIGNMENT_AVAILABLE = true;

/** Identity `EventStaffResponse`. */
interface EventStaffDto {
  membershipId: string;
  accountId: string;
  eventId: string;
  fullName: string | null;
  email: string;
  avatarUrl: string | null;
  roleCode: OrgRoleCode;
  assignedAt: string;
  assignedBy: string;
}

function eventStaffPath(eventId: string) {
  return `${API_PATHS.orgEvents}/${encodeURIComponent(eventId)}/staff`;
}

/** Largest page Identity accepts (`PageRequest.MAX_SIZE`); the invitation panel has no pager. */
const INVITATION_PAGE_SIZE = 100;

/** Identity `OrganizationMemberResponse`. */
interface MemberDto {
  membershipId: string;
  accountId: string;
  fullName: string | null;
  email: string;
  avatarUrl: string | null;
  roleCode: OrgRoleCode;
  isRepresentative: boolean;
  status: "ACTIVE" | "IN_ACTIVE";
  joinedAt: string;
  leftAt: string | null;
  eventIds: string[];
}

/** Identity `OrganizationInvitationResponse`; the token is never returned. */
interface InvitationDto {
  id: string;
  email: string;
  roleCode: OrgRoleCode;
  status: OrgInvitationStatus;
  invitedByAccountId: string;
  invitedByName: string | null;
  expiresAt: string;
  lastSentAt: string;
  sendCount: number;
  respondedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

/** Identity `InvitationDetailResponse`, readable by the token holder before sign-in. */
interface InvitationDetailDto {
  invitationId: string;
  organizationId: string;
  organizationName: string | null;
  email: string;
  roleCode: OrgRoleCode;
  invitedByName: string | null;
  status: OrgInvitationStatus;
  expiresAt: string;
  respondedAt: string | null;
}

interface PageDto<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

const membersPath = IDENTITY_API_PATHS.organizationMembers;
const invitationsPath = IDENTITY_API_PATHS.organizationInvitations;

function memberPath(memberId: string) {
  return `${membersPath}/${encodeURIComponent(memberId)}`;
}

function invitationPath(invitationId: string) {
  return `${invitationsPath}/${encodeURIComponent(invitationId)}`;
}

function tokenPath(token: string) {
  return `${IDENTITY_API_PATHS.invitations}/${encodeURIComponent(token)}`;
}

function toMember(dto: MemberDto): OrgStaffMember {
  return {
    id: dto.membershipId,
    account_id: dto.accountId,
    full_name: dto.fullName,
    email: dto.email,
    role_code: dto.roleCode,
    is_representative: dto.isRepresentative,
    event_ids: dto.roleCode === "ORG_MANAGER" ? [] : (dto.eventIds ?? []),
    status: dto.status,
    joined_at: dto.joinedAt,
    left_at: dto.leftAt,
  };
}

function toInvitation(dto: InvitationDto, organization: { id: string; name: string }): OrgInvitation {
  return {
    id: dto.id,
    org_id: organization.id,
    organization_name: organization.name,
    email: dto.email,
    role_code: dto.roleCode,
    invited_by_name: dto.invitedByName ?? "",
    event_ids: [],
    expires_at: dto.expiresAt,
    status: dto.status,
  };
}

function toInvitationDetail(dto: InvitationDetailDto): OrgInvitation {
  return {
    id: dto.invitationId,
    org_id: dto.organizationId,
    organization_name: dto.organizationName ?? "",
    email: dto.email,
    role_code: dto.roleCode,
    invited_by_name: dto.invitedByName ?? "",
    event_ids: [],
    expires_at: dto.expiresAt,
    status: dto.status,
  };
}

/** Event list from Catalog for both the "assigned events" column and the manager's assignment dialog. */
async function readAssignedEventNames(
  members: MemberDto[],
  includeAssignableEvents: boolean,
  signal?: AbortSignal,
): Promise<OrgStaffData["events"]> {
  const hasAssignments = members.some(
    (member) => member.roleCode !== "ORG_MANAGER" && member.eventIds?.length,
  );
  if (!includeAssignableEvents && !hasAssignments) return [];
  try {
    const events = await fetchOrgEventLedger("vi", signal);
    return events.map(({ id, name, venue, status, is_sale_paused, sessions }) => ({ id, name, venue, status, is_sale_paused, sessions }));
  } catch (error) {
    if (signal?.aborted) throw error;
    return [];
  }
}

/** Open invitations and expired ones that can still be resent; answered ones are history. */
async function readOpenInvitations(signal?: AbortSignal): Promise<InvitationDto[]> {
  const read = (status: OrgInvitationStatus) =>
    identityDataRequest<PageDto<InvitationDto>>(
      `${invitationsPath}?status=${status}&page=0&size=${INVITATION_PAGE_SIZE}`,
      { signal },
    );
  const [pending, expired] = await Promise.all([read("PENDING"), read("EXPIRED")]);
  return [...pending.content, ...expired.content];
}

/**
 * Loads members, the events they can be assigned to and, for managers, open invitations.
 * @param includeInvitations only ORG_MANAGER may list invitations; others would get 403
 * @param eventId when set, the event's assignments come from its staff endpoint, which is authoritative
 * @throws ApiError `ERR_FORBIDDEN` for check-in staff, `ORG_NOT_MEMBER` without a membership
 */
export async function loadOrgStaff(
  includeInvitations = false,
  organization: { id: string; name: string } = { id: "", name: "" },
  signal?: AbortSignal,
  eventId = "",
): Promise<{ data: OrgStaffData }> {
  const [allMembers, invitations, assigned] = await Promise.all([
    identityDataRequest<MemberDto[]>(membersPath, { signal }),
    includeInvitations ? readOpenInvitations(signal) : Promise.resolve([]),
    eventId ? identityDataRequest<EventStaffDto[]>(eventStaffPath(eventId), { signal }) : Promise.resolve(null),
  ]);
  const assignedIds = new Set(assigned?.map((staff) => staff.membershipId));
  const members = allMembers
    .filter((member) => member.status === "ACTIVE")
    .map((member) => {
      if (!assigned) return member;
      const others = (member.eventIds ?? []).filter((id) => id !== eventId);
      return { ...member, eventIds: assignedIds.has(member.membershipId) ? [...others, eventId] : others };
    });
  const events = await readAssignedEventNames(members, includeInvitations, signal);
  return {
    data: {
      members: members.map(toMember),
      events,
      invitations: invitations.map((invitation) => toInvitation(invitation, organization)),
    },
  };
}

/**
 * Sends one staff action to Identity. Writes are not retried: a repeated invitation would be
 * rejected as already pending rather than duplicated, but the caller decides when to resend.
 * @throws ApiError with the Identity error code (for example `ORG_INVITATION_ALREADY_PENDING`)
 */
export async function submitStaffCommand(command: StaffCommand): Promise<void> {
  switch (command.type) {
    case "leave":
      await identityDataRequest<{ left: boolean }>(IDENTITY_API_PATHS.currentMembership, { method: "DELETE" });
      return;
    case "invite": {
      const parsed = inviteStaffSchema.safeParse(command.values);
      if (!parsed.success) throw new ApiError("ORG_INVITATION_EMAIL_INVALID", "Invalid invitation email", 400);
      await identityDataRequest<InvitationDto>(invitationsPath, {
        method: "POST",
        body: JSON.stringify({ email: parsed.data.email, roleCode: parsed.data.role_code }),
      });
      return;
    }
    case "role":
      await identityDataRequest<MemberDto>(memberPath(command.id), {
        method: "PATCH",
        body: JSON.stringify({ roleCode: command.role }),
      });
      return;
    case "remove":
      await identityDataRequest<unknown>(memberPath(command.id), { method: "DELETE" });
      return;
    case "resend":
      await identityDataRequest<InvitationDto>(`${invitationPath(command.id)}/resend`, { method: "POST" });
      return;
    case "revoke":
      if (command.ids.length === 1) {
        await identityDataRequest<InvitationDto>(invitationPath(command.ids[0]), { method: "DELETE" });
        return;
      }
      await identityDataRequest<unknown>(`${invitationsPath}/revocations`, {
        method: "POST",
        body: JSON.stringify({ invitationIds: command.ids }),
      });
      return;
    case "assign":
      if (command.assigned) {
        await identityDataRequest<EventStaffDto>(eventStaffPath(command.eventId), {
          method: "POST",
          body: JSON.stringify({ memberId: command.id }),
        });
      } else {
        await identityDataRequest<unknown>(`${eventStaffPath(command.eventId)}/${encodeURIComponent(command.id)}`, {
          method: "DELETE",
        });
      }
      return;
    default:
      throw new ApiError("CLIENT_STAFF_COMMAND_UNSUPPORTED", "Unsupported staff command", 400);
  }
}

/** Reads a token-addressed invitation; works before sign-in. */
export async function loadInvitation(token: string, signal?: AbortSignal): Promise<{ data: OrgInvitation }> {
  const detail = await identityDataRequest<InvitationDetailDto>(tokenPath(token), { signal });
  return { data: toInvitationDetail(detail) };
}

/**
 * Accepts or rejects as the signed-in account; Identity checks the invited email and, on
 * acceptance, that the account belongs to no organization. Returns the invitation as stored after.
 * @throws ApiError `ERR_UNAUTHORIZED` without a session, `ORG_INVITATION_*` otherwise
 */
export async function respondInvitation(token: string, accept: boolean): Promise<{ data: OrgInvitation }> {
  await identityDataRequest<unknown>(`${tokenPath(token)}/${accept ? "acceptance" : "rejection"}`, { method: "POST" });
  return loadInvitation(token);
}
