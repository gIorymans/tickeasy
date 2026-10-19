import { ORG_ROUTES } from "@/config/org-routes";
import type { OrgMembership, OrgRoleCode } from "@/types/organization";

/**
 * Workspace capabilities derived from the permission matrix (account-authorization-business.md 6.2).
 * Only capabilities the UI shows or hides are listed; the gateway still checks every call.
 */
export type OrgCapability =
  /** Settlements, fees, payables and net revenue: org managers only. */
  | "viewFinance"
  /** Organization profile, legal details and payout account: org managers only. */
  | "viewOrganizationProfile"
  /** Invite, change role or remove staff: org managers only. */
  | "manageMembers"
  /** Cancel an event or a session: org managers only (rule 6.1). */
  | "cancelEvents"
  /** Every event of the organization, not only assigned ones. */
  | "accessAllEvents"
  /** Create drafts and submit them for review. */
  | "createEvents"
  /** Pause and resume sales of the events in scope. */
  | "pauseSales"
  /** Legal change requests, removing other managers, transferring or closing (rule 6.3). */
  | "representativeActions";

const ROLE_CAPABILITIES: Record<OrgRoleCode, ReadonlySet<OrgCapability>> = {
  ORG_MANAGER: new Set<OrgCapability>([
    "viewFinance",
    "viewOrganizationProfile",
    "manageMembers",
    "cancelEvents",
    "accessAllEvents",
    "createEvents",
    "pauseSales",
  ]),
  EVENT_MANAGER: new Set<OrgCapability>(["createEvents", "pauseSales"]),
  CHECKIN_STAFF: new Set<OrgCapability>(),
};

/**
 * Whether the member's role ever grants a capability, regardless of data state.
 * Capabilities a role never has are hidden; capabilities blocked by data state are
 * shown disabled with a reason (ORGANIZATION_DESIGN.md Overview).
 */
export function hasOrgCapability(membership: OrgMembership, capability: OrgCapability): boolean {
  if (capability === "representativeActions") {
    return membership.role === "ORG_MANAGER" && membership.isRepresentative;
  }
  return ROLE_CAPABILITIES[membership.role].has(capability);
}

/** Roles that work in the web workspace; check-in staff only use the scanner app. */
export function canUseWebWorkspace(membership: OrgMembership): boolean {
  return membership.role !== "CHECKIN_STAFF";
}

export type OrgNavKey = "events" | "seatMaps" | "members" | "settlements" | "organization";

export interface OrgNavItem {
  key: OrgNavKey;
  href: string;
  /** Capability required to see the item; null means every workspace role. */
  capability: OrgCapability | null;
}

/** Organization-level navigation in display order (ORGANIZATION_DESIGN.md Layout). */
const ORG_NAV_ITEMS: readonly OrgNavItem[] = [
  { key: "events", href: ORG_ROUTES.events, capability: null },
  { key: "seatMaps", href: ORG_ROUTES.seatMaps, capability: null },
  { key: "members", href: ORG_ROUTES.members, capability: null },
  { key: "settlements", href: ORG_ROUTES.settlements, capability: "viewFinance" },
  { key: "organization", href: ORG_ROUTES.profile, capability: "viewOrganizationProfile" },
];

/** Navigation items the member may see: 5 for org managers, 3 for event managers. */
export function getOrgNavItems(membership: OrgMembership): OrgNavItem[] {
  return ORG_NAV_ITEMS.filter(
    (item) => item.capability === null || hasOrgCapability(membership, item.capability),
  );
}

/**
 * Whether a nav item is the current section for a locale-free pathname.
 * @param pathname e.g. `/org/events/abc/sessions`
 */
export function isOrgNavItemActive(item: OrgNavItem, pathname: string): boolean {
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/** Workspace restriction while the organization is suspended (business rule 3.6). */
export function isOrganizationSuspended(membership: OrgMembership): boolean {
  return membership.organization.status === "SUSPENDED";
}
