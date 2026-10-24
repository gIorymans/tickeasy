import { ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import { inviteStaffSchema } from "@/lib/organization/staff";
import type { OrgInvitation, OrgStaffData, OrgStaffMember, StaffCommand, StaffMockState } from "@/types/org-staff";
import { mockGetCurrentAccount } from "./session.mock";
import { mockGetCurrentMembership, mockGetOrgEvent, mockGetOrgEvents } from "./org-workspace.mock";
import { readMockCookie } from "./mock-utils";
import { readStaffState, writeStaffState } from "./org-staff-store";
import { readProfileState } from "./org-profile-store";

/** Scenarios: loading, empty, error, mutation-error. Fixture invitation IDs: pending, expired, revoked. */
export const MOCK_STAFF_COOKIE = "tickeasy_mock_staff";
const INVITATION_VALIDITY_MS = 7 * 86_400_000;
function fail(code: string, status = 409): never {
  throw new ApiError(code, code, status);
}

function actor() {
  const membership = mockGetCurrentMembership().data;
  if (!membership || membership.role_code === "CHECKIN_STAFF") fail("STAFF_FORBIDDEN", 403);
  return membership;
}

function initialState(): StaffMockState {
  const membership = actor();
  const account = mockGetCurrentAccount().data;
  const events = mockGetOrgEvents().data.map(({ id, name }) => ({ id, name }));
  const member: OrgStaffMember = { id: membership.membership_id, account_id: account.id, full_name: account.full_name, email: account.email, role_code: membership.role_code, is_representative: membership.is_representative, event_ids: membership.role_code === "EVENT_MANAGER" ? events.map((event) => event.id) : [], status: "ACTIVE", joined_at: "2026-09-01T02:00:00Z", left_at: null };
  const other = (id: string, name: string, email: string, role: OrgStaffMember["role_code"]): OrgStaffMember => ({ ...member, id, account_id: id, full_name: name, email, role_code: role, is_representative: false, event_ids: events.slice(0, 3).map((event) => event.id) });
  const base: OrgInvitation = { id: "pending", org_id: membership.organization.id, organization_name: membership.organization.display_name, email: "le.thu.ha@example.com", role_code: "CHECKIN_STAFF", invited_by_name: account.full_name ?? account.email, event_ids: events.slice(0, 1).map((event) => event.id), expires_at: new Date(Date.now() + 5 * 86_400_000).toISOString(), status: "PENDING" };
  return { memberships: {}, data: { events, members: [member,
    { ...other("staff-manager", "Trần Minh Châu", "tran.minh.chau@example.com", "ORG_MANAGER"), is_representative: !membership.is_representative },
    other("staff-event", "Lê Hoàng Phương", "le.hoang.phuong@example.com", "EVENT_MANAGER"),
    other("staff-checkin", "Phạm Thanh Bình", "pham.thanh.binh@example.com", "CHECKIN_STAFF")],
    invitations: [base, { ...base, id: "expired", email: "vu.minh.tam@example.com", expires_at: new Date(Date.now() - 86_400_000).toISOString() }, { ...base, id: "revoked", status: "REVOKED" }] } };
}

function state() {
  const existing = readStaffState();
  if (existing) return existing;
  const created = initialState();
  writeStaffState(created);
  return created;
}

function validateRecipient(email: string, data: OrgStaffData) {
  if (data.members.some((member) => member.email.toLowerCase() === email && member.status === "ACTIVE") || email === "member@example.com") fail("STAFF_ALREADY_MEMBER");
  if (email === "locked@example.com") fail("STAFF_LOCKED");
  if (email === "admin@example.com") fail("STAFF_PLATFORM_ADMIN");
}

/** Return organization staff; event reads recheck assignment access and expose no invitations to staff. */
export function mockGetStaff(eventId?: string): ApiResponse<OrgStaffData> {
  const membership = actor();
  if (eventId) mockGetOrgEvent(eventId);
  if (readMockCookie(MOCK_STAFF_COOKIE) === "error") fail("STAFF_UNAVAILABLE", 503);
  const data = structuredClone(state().data);
  const profile = readProfileState();
  data.members = data.members.filter((member) => member.status === "ACTIVE").map((member) => member.id === membership.membership_id ? { ...member, role_code: membership.role_code, is_representative: membership.is_representative } : member);
  if (profile?.data.transfer?.status === "COMPLETED") data.members = data.members.map((member) => ({ ...member, is_representative: member.id === profile.data.representative_membership_id }));
  data.events = mockGetOrgEvents().data.map(({ id, name }) => ({ id, name }));
  if (membership.role_code !== "ORG_MANAGER") data.invitations = [];
  if (readMockCookie(MOCK_STAFF_COOKIE) === "empty") { data.members = []; data.invitations = []; }
  return { data, meta: {} };
}

/** Apply one atomic mock staff command after refreshing authorization and target state. */
export function mockStaffCommand(command: StaffCommand): ApiResponse<null> {
  const membership = actor();
  const snapshot = structuredClone(state());
  const data = snapshot.data;
  if (readMockCookie(MOCK_STAFF_COOKIE) === "mutation-error") fail("STAFF_UNAVAILABLE", 503);
  if (command.type !== "leave" && command.type !== "assign" && membership.role_code !== "ORG_MANAGER") fail("STAFF_FORBIDDEN", 403);
  if (command.type === "invite") {
    const result = inviteStaffSchema.safeParse({ ...command.values, email: command.values.email.trim() });
    if (!result.success) fail("STAFF_INVALID", 422);
    const values = result.data;
    validateRecipient(values.email, data);
    if (data.invitations.some((item) => item.email === values.email && item.status === "PENDING" && Date.parse(item.expires_at) > Date.now())) fail("STAFF_INVITED");
    const events = mockGetOrgEvents().data;
    if (values.event_ids.some((id) => !events.some((event) => event.id === id))) fail("STAFF_FORBIDDEN", 403);
    data.invitations.unshift({ ...values, event_ids: values.role_code === "ORG_MANAGER" ? [] : values.event_ids, id: crypto.randomUUID(), org_id: membership.organization.id, organization_name: membership.organization.display_name, invited_by_name: mockGetCurrentAccount().data.full_name ?? mockGetCurrentAccount().data.email, expires_at: new Date(Date.now() + INVITATION_VALIDITY_MS).toISOString(), status: "PENDING" });
  } else if (command.type === "resend" || command.type === "revoke") {
    const ids = command.type === "revoke" ? command.ids : [command.id];
    const targets = ids.map((id) => data.invitations.find((item) => item.id === id));
    if (!ids.length || targets.some((item) => !item || item.status !== "PENDING")) fail("STAFF_INVITATION_CHANGED");
    for (const invitation of targets) {
      if (!invitation) fail("STAFF_NOT_FOUND", 404);
      if (command.type === "resend") {
        if (Date.parse(invitation.expires_at) > Date.now()) fail("STAFF_NOT_EXPIRED");
        validateRecipient(invitation.email, data);
        invitation.id = crypto.randomUUID();
        invitation.expires_at = new Date(Date.now() + INVITATION_VALIDITY_MS).toISOString();
      } else invitation.status = "REVOKED";
    }
  } else {
    const id = command.type === "leave" ? membership.membership_id : command.id;
    const target = data.members.find((member) => member.id === id && member.status === "ACTIVE");
    if (!target) fail("STAFF_NOT_FOUND", 404);
    if (command.type === "assign") {
      mockGetOrgEvent(command.eventId);
      if (target.role_code === "ORG_MANAGER" || (membership.role_code !== "ORG_MANAGER" && target.role_code !== "CHECKIN_STAFF")) fail("STAFF_FORBIDDEN", 403);
      target.event_ids = command.assigned ? [...new Set([...target.event_ids, command.eventId])] : target.event_ids.filter((eventId) => eventId !== command.eventId);
    } else {
      if (target.is_representative || (command.type !== "leave" && (target.id === membership.membership_id || (target.role_code === "ORG_MANAGER" && !membership.is_representative)))) fail("STAFF_FORBIDDEN", 403);
      if (command.type === "role") {
        target.role_code = command.role;
        if (command.role === "ORG_MANAGER") target.event_ids = [];
      } else {
        target.status = "IN_ACTIVE"; target.left_at = new Date().toISOString(); target.event_ids = [];
        snapshot.memberships[target.account_id] = null;
      }
    }
  }
  writeStaffState(snapshot);
  return { data: null, meta: {} };
}

/** Public invitation detail is available before registration; acceptance remains authenticated. */
export function mockGetInvitation(id: string): ApiResponse<OrgInvitation> {
  const invitation = readStaffState()?.data.invitations.find((item) => item.id === id);
  if (!invitation) fail("STAFF_NOT_FOUND", 404);
  return { data: structuredClone(invitation), meta: {} };
}

/** Accept or decline only with the invited email and a fresh invitation/eligibility check. */
export function mockRespondInvitation(id: string, accept: boolean): ApiResponse<OrgInvitation> {
  const account = mockGetCurrentAccount().data;
  const snapshot = structuredClone(readStaffState());
  if (!snapshot) fail("STAFF_NOT_FOUND", 404);
  const invitation = snapshot.data.invitations.find((item) => item.id === id);
  if (!invitation) fail("STAFF_NOT_FOUND", 404);
  if (invitation.status === "REVOKED") fail("STAFF_REVOKED");
  if (invitation.status !== "PENDING") fail("STAFF_INVITATION_CHANGED");
  if (Date.parse(invitation.expires_at) <= Date.now()) fail("STAFF_EXPIRED");
  if (account.email.toLowerCase() !== invitation.email.toLowerCase()) fail("STAFF_WRONG_EMAIL", 403);
  if (accept) {
    if (mockGetCurrentMembership().data) fail("STAFF_ALREADY_MEMBER");
    validateRecipient(account.email.toLowerCase(), snapshot.data);
    const member: OrgStaffMember = { id: crypto.randomUUID(), account_id: account.id, full_name: account.full_name, email: account.email, role_code: invitation.role_code, is_representative: false, event_ids: invitation.event_ids, status: "ACTIVE", joined_at: new Date().toISOString(), left_at: null };
    snapshot.data.members.push(member);
    snapshot.memberships[account.id] = { membership_id: member.id, role_code: member.role_code, is_representative: false, organization: { id: invitation.org_id, display_name: invitation.organization_name, logo_url: null, status: "ACTIVE", suspension_reason: null } };
  }
  invitation.status = accept ? "ACCEPTED" : "DECLINED";
  writeStaffState(snapshot);
  return { data: invitation, meta: {} };
}
