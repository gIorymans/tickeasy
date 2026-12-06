import type { CityDto, LocalizedTextDto } from "./catalog";

/**
 * Role codes of an organization membership (identity-service `roles.code`).
 * Check-in staff only use the scanner app, so they never reach the web workspace.
 */
export type OrgRoleCode = "ORG_MANAGER" | "EVENT_MANAGER" | "CHECKIN_STAFF";

/** identity-service `organization_status`. */
export type OrganizationStatus = "ACTIVE" | "SUSPENDED";

/** Gateway payload for the signed-in account's membership (`organization_memberships` + `organizations`). */
export interface OrgMembershipDto {
  membership_id: string;
  role_code: OrgRoleCode;
  is_representative: boolean;
  organization: {
    id: string;
    display_name: string;
    logo_url: string | null;
    status: OrganizationStatus;
    /**
     * Reason recorded by the platform admin when suspending (business rule 3.6).
     * Not yet a column in identity-service `organizations`; see the open question in the task report.
     */
    suspension_reason: string | null;
  };
}

/** Membership as used by the workspace UI. */
export interface OrgMembership {
  membershipId: string;
  role: OrgRoleCode;
  isRepresentative: boolean;
  organization: {
    id: string;
    displayName: string;
    logoUrl: string | null;
    status: OrganizationStatus;
    suspensionReason: string | null;
  };
}

/** catalog-service `events.status`. */
export type OrgEventStatusDto =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "PUBLISHED"
  | "COMPLETED"
  | "CANCELLED";

/** catalog-service `event_sessions.status`. */
export type OrgSessionStatus = "SCHEDULED" | "CANCELLED" | "COMPLETED";

/** Event as returned to the organization workspace (catalog `events` + `event_sessions`). */
export interface OrgEventDto {
  id: string;
  slug: string;
  name: LocalizedTextDto;
  venue: { name: LocalizedTextDto; city: CityDto };
  status: OrgEventStatusDto;
  is_sale_paused: boolean;
  /** Display name of `events.pausedBy`, resolved by the gateway. */
  paused_by_name: string | null;
  paused_at: string | null;
  sessions: { id: string; starts_at: string; status: OrgSessionStatus }[];
  /** Locked platform fee in basis points; omitted (null) for roles that may not see fees. */
  fee_rate_bp: number | null;
  fee_locked_at: string | null;
  /** Admin note when the first approval was rejected (`events.approval.reviewNote`), verbatim. */
  rejection_note: string | null;
  /** Content an administrator removed (`events.contentRemoval`) that the organizer has not replaced yet. */
  content_removal: { fields: string[]; reason: string; removed_at: string } | null;
  /** Latest `event_change_requests` entry that is still pending or was rejected. */
  change_request: {
    status: "PENDING" | "REJECTED";
    submitted_at: string;
    reason: string;
    review_note: string | null;
  } | null;
  /** True once a settlement period exists for the event (payment-service). */
  has_settlement: boolean;
}

/**
 * Lifecycle shown in the workspace: `events.status` combined with `isSalePaused`,
 * because a paused event keeps `PUBLISHED` as its main status.
 */
export type OrgEventState =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "ON_SALE"
  | "SALE_PAUSED"
  | "COMPLETED"
  | "CANCELLED";

export interface OrgEvent {
  id: string;
  slug: string;
  name: string;
  venueName: string;
  cityName: string;
  state: OrgEventState;
  pausedByName: string | null;
  pausedAt: string | null;
  sessions: { id: string; startsAt: string; status: OrgSessionStatus }[];
  feeRateBp: number | null;
  feeLockedAt: string | null;
  rejectionNote: string | null;
  contentRemoval: { fields: string[]; reason: string; removedAt: string } | null;
  changeRequest: {
    status: "PENDING" | "REJECTED";
    submittedAt: string;
    reason: string;
    reviewNote: string | null;
  } | null;
  hasSettlement: boolean;
}

/** Analytics settlement lifecycle, omitted for members without finance access. */
export type OrgSettlementStatus =
  | "CALCULATED" | "ON_HOLD" | "APPROVED" | "PARTIALLY_PAID" | "PAID" | "CANCELLED";

/** Gateway list projection combining catalog details and the analytics sales read model. */
export interface OrgEventListItemDto extends OrgEventDto {
  banner_url: string | null;
  category_name: LocalizedTextDto;
  /** Null while the analytics read model is not available to the ledger. */
  tickets_sold: number | null;
  tickets_issued: number | null;
  gross_amount: number | null;
  currency: "VND";
  settlement_status: OrgSettlementStatus | null;
  next_action: { code: OrgEventNextAction; count: number | null } | null;
}

export type OrgEventNextAction =
  | "REVIEW_REQUIRED" | "CHANGE_REJECTED" | "REFUND_POLICY_MISSING"
  | "SETTLEMENT_READY" | "SETTLEMENT_HELD";

export interface OrgEventListItem extends OrgEvent {
  bannerUrl: string | null;
  categoryName: string;
  ticketsSold: number | null;
  ticketsIssued: number | null;
  grossAmount: number | null;
  currency: "VND";
  settlementStatus: OrgSettlementStatus | null;
  nextAction: { code: OrgEventNextAction; count: number | null } | null;
}
