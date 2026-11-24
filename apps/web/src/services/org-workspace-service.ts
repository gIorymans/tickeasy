import { IDENTITY_API_PATHS, IS_IDENTITY_MOCK } from "@/config/identity";
import { fetchOrgEventDetail, fetchOrgEventLedger, IS_ORG_EVENTS_MOCKED } from "@/services/org-event-service";
import type { AppLocale } from "@/i18n/routing";
import { isApiError } from "@/lib/api/api-error";
import { identityDataRequest } from "@/lib/identity/client";
import { toOrgEventState } from "@/lib/organization/event-state";
import { withMockLatency } from "@/mocks/mock-utils";
import { mockGetCurrentMembership, mockGetOrgEvent } from "@/mocks/org-workspace.mock";
import { mockGetOrgEventList } from "@/mocks/org-event-list.mock";
import type { OrgEventListItem } from "@/types/organization";
import type { OrgEvent, OrgEventDto, OrgMembership, OrgMembershipDto } from "@/types/organization";

function toMembership(dto: OrgMembershipDto): OrgMembership {
  return {
    membershipId: dto.membership_id,
    role: dto.role_code,
    isRepresentative: dto.is_representative,
    organization: {
      id: dto.organization.id,
      displayName: dto.organization.display_name,
      logoUrl: dto.organization.logo_url,
      status: dto.organization.status,
      suspensionReason: dto.organization.suspension_reason,
    },
  };
}

interface IdentityMembershipDto {
  membershipId: string;
  organizationId: string;
  organizationName: string;
  organizationStatus: "ACTIVE" | "SUSPENDED" | "CLOSED";
  roleCode: "ORG_MANAGER" | "EVENT_STAFF" | "EVENT_MANAGER" | "CHECKIN_STAFF";
  isRepresentative: boolean;
}

interface IdentityOrganizationDto {
  logoUrl: string | null;
  status: "ACTIVE" | "SUSPENDED" | "CLOSED";
}

function toIdentityMembership(
  dto: IdentityMembershipDto,
  organization: IdentityOrganizationDto,
): OrgMembership {
  return {
    membershipId: dto.membershipId,
    role: dto.roleCode === "EVENT_STAFF" ? "EVENT_MANAGER" : dto.roleCode,
    isRepresentative: dto.isRepresentative,
    organization: {
      id: dto.organizationId,
      displayName: dto.organizationName,
      logoUrl: organization.logoUrl,
      status: organization.status === "SUSPENDED" ? "SUSPENDED" : "ACTIVE",
      suspensionReason: null,
    },
  };
}

/**
 * Event content is written in one language and the translation is optional, so a missing (or
 * draft-empty) text falls back to the other language instead of reaching the screens as null.
 */
function localized(value: Partial<Record<AppLocale, string | null>> | null | undefined, locale: AppLocale): string {
  const other: AppLocale = locale === "vi" ? "en" : "vi";
  return value?.[locale] || value?.[other] || "";
}

function toOrgEvent(dto: OrgEventDto, locale: AppLocale): OrgEvent {
  return {
    id: dto.id,
    slug: dto.slug,
    name: localized(dto.name, locale),
    venueName: localized(dto.venue?.name, locale),
    cityName: localized(dto.venue?.city?.name, locale),
    state: toOrgEventState(dto.status, dto.is_sale_paused),
    pausedByName: dto.paused_by_name,
    pausedAt: dto.paused_at,
    sessions: dto.sessions.map((session) => ({
      id: session.id,
      startsAt: session.starts_at,
      status: session.status,
    })),
    feeRateBp: dto.fee_rate_bp,
    feeLockedAt: dto.fee_locked_at,
    rejectionNote: dto.rejection_note,
    changeRequest: dto.change_request && {
      status: dto.change_request.status,
      submittedAt: dto.change_request.submitted_at,
      reason: dto.change_request.reason,
      reviewNote: dto.change_request.review_note,
    },
    hasSettlement: dto.has_settlement,
  };
}

/**
 * Loads the signed-in account's organization membership.
 * @returns the membership, or null when the account belongs to no organization
 * @throws ApiError `AUTH_UNAUTHENTICATED` without a session, or when the call failed
 */
export async function fetchCurrentMembership(signal?: AbortSignal): Promise<OrgMembership | null> {
  if (IS_IDENTITY_MOCK) {
    const response = await withMockLatency(mockGetCurrentMembership, signal);
    return response.data && toMembership(response.data);
  }
  // The membership answers first: without one, the organization call fails with 403 ORG_NOT_MEMBER,
  // which would otherwise race the 404 and surface as a load error.
  let membership: IdentityMembershipDto;
  try {
    membership = await identityDataRequest<IdentityMembershipDto>(IDENTITY_API_PATHS.currentMembership, { signal });
  } catch (error) {
    if (isApiError(error) && error.status === 404) return null;
    throw error;
  }
  const organization = await identityDataRequest<IdentityOrganizationDto>(IDENTITY_API_PATHS.currentOrganization, {
    signal,
  });
  return toIdentityMembership(membership, organization);
}

/**
 * Loads one event of the current organization for the workspace.
 * @param eventId catalog `events` id
 * @throws ApiError `ORG_EVENT_FORBIDDEN` (not assigned), `CATALOG_EVENT_NOT_FOUND`,
 *   `ORG_ROLE_CHANGED` / `ORG_MEMBERSHIP_REVOKED` after a membership change
 */
export async function fetchOrgEvent(
  eventId: string,
  locale: AppLocale,
  signal?: AbortSignal,
): Promise<OrgEvent> {
  const response = IS_ORG_EVENTS_MOCKED
    ? await withMockLatency(() => mockGetOrgEvent(eventId), signal)
    : { data: await fetchOrgEventDetail(eventId, signal) };
  return toOrgEvent(response.data, locale);
}

/** Loads the authorized event ledger; catalog and analytics are composed by the Gateway. */
export async function fetchOrgEventList(locale: AppLocale, signal?: AbortSignal): Promise<OrgEventListItem[]> {
  const response = IS_ORG_EVENTS_MOCKED
    ? await withMockLatency(mockGetOrgEventList, signal)
    : { data: await fetchOrgEventLedger(locale, signal) };
  return response.data.map((dto) => ({
    ...toOrgEvent(dto, locale),
    bannerUrl: dto.banner_url,
    categoryName: localized(dto.category_name, locale),
    ticketsSold: dto.tickets_sold,
    ticketsIssued: dto.tickets_issued,
    grossAmount: dto.gross_amount,
    currency: dto.currency,
    settlementStatus: dto.settlement_status,
    nextAction: dto.next_action,
  }));
}
