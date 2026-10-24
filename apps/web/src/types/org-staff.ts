import type { LocalizedTextDto } from "./catalog";
import type { OrgMembershipDto, OrgRoleCode } from "./organization";

/** Identity membership joined with its account and event assignment projection. */
export interface OrgStaffMember {
  id: string;
  account_id: string;
  full_name: string | null;
  email: string;
  role_code: OrgRoleCode;
  is_representative: boolean;
  event_ids: string[];
  status: "ACTIVE" | "IN_ACTIVE";
  joined_at: string;
  left_at: string | null;
}

/** Provisional UI contract: invitation persistence/API is not specified in Identity yet. */
export interface OrgInvitation {
  id: string;
  org_id: string;
  organization_name: string;
  email: string;
  role_code: OrgRoleCode;
  invited_by_name: string;
  event_ids: string[];
  expires_at: string;
  status: "PENDING" | "ACCEPTED" | "DECLINED" | "REVOKED";
}

export interface OrgStaffData {
  members: OrgStaffMember[];
  invitations: OrgInvitation[];
  events: { id: string; name: LocalizedTextDto }[];
}

export interface InviteStaffValues {
  email: string;
  role_code: OrgRoleCode;
  event_ids: string[];
}

export type StaffCommand =
  | { type: "invite"; values: InviteStaffValues }
  | { type: "role"; id: string; role: OrgRoleCode }
  | { type: "remove"; id: string }
  | { type: "leave" }
  | { type: "revoke"; ids: string[] }
  | { type: "resend"; id: string }
  | { type: "assign"; id: string; eventId: string; assigned: boolean };

export interface StaffMockState {
  data: OrgStaffData;
  memberships: Record<string, OrgMembershipDto | null>;
}
