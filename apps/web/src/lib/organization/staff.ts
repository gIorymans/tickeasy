import { z } from "zod";
import type { OrgMembership, OrgRoleCode } from "@/types/organization";
import type { OrgStaffMember } from "@/types/org-staff";

export const STAFF_ROLES: readonly OrgRoleCode[] = ["ORG_MANAGER", "EVENT_MANAGER", "CHECKIN_STAFF"];
export const inviteStaffSchema = z.object({
  email: z.email().max(254).transform((value) => value.trim().toLowerCase()),
  role_code: z.enum(["ORG_MANAGER", "EVENT_MANAGER", "CHECKIN_STAFF"]),
  event_ids: z.array(z.string()),
});

/** Other managers may only be changed by the representative; self changes use leaving. */
export function canManageMember(actor: OrgMembership, target: OrgStaffMember): boolean {
  return actor.role === "ORG_MANAGER" && target.id !== actor.membershipId && !target.is_representative
    && (target.role_code !== "ORG_MANAGER" || actor.isRepresentative);
}

/** Event managers may assign existing check-in staff only. */
export function canAssignMember(actor: OrgMembership, target: OrgStaffMember): boolean {
  return target.role_code !== "ORG_MANAGER" && (actor.role === "ORG_MANAGER"
    || (actor.role === "EVENT_MANAGER" && target.role_code === "CHECKIN_STAFF"));
}
