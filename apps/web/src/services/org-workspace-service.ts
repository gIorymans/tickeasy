import { API_PATHS, IS_MOCK_API } from "@/config/api";
import type { AppLocale } from "@/i18n/routing";
import { apiRequest } from "@/lib/api/client";
import { toOrgEventState } from "@/lib/organization/event-state";
import { withMockLatency } from "@/mocks/mock-utils";
import { mockGetCurrentMembership, mockGetOrgEvent } from "@/mocks/org-workspace.mock";
import { mockGetOrgEventList } from "@/mocks/org-event-list.mock";
import type { OrgEventListItem, OrgEventListItemDto } from "@/types/organization";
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

function toOrgEvent(dto: OrgEventDto, locale: AppLocale): OrgEvent {
  return {
    id: dto.id,
    slug: dto.slug,
    name: dto.name[locale],
    venueName: dto.venue.name[locale],
    cityName: dto.venue.city.name[locale],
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
  const response = IS_MOCK_API
    ? await withMockLatency(mockGetCurrentMembership, signal)
    : await apiRequest<OrgMembershipDto | null>(API_PATHS.currentMembership, { signal });
  return response.data && toMembership(response.data);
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
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetOrgEvent(eventId), signal)
    : await apiRequest<OrgEventDto>(`${API_PATHS.orgEvents}/${encodeURIComponent(eventId)}`, {
        signal,
        headers: { "Accept-Language": locale },
      });
  return toOrgEvent(response.data, locale);
}

/** Loads the authorized event ledger; catalog and analytics are composed by the Gateway. */
export async function fetchOrgEventList(locale: AppLocale, signal?: AbortSignal): Promise<OrgEventListItem[]> {
  const response = IS_MOCK_API
    ? await withMockLatency(mockGetOrgEventList, signal)
    : await apiRequest<OrgEventListItemDto[]>(API_PATHS.orgEvents, {
        signal, headers: { "Accept-Language": locale },
      });
  return response.data.map((dto) => ({
    ...toOrgEvent(dto, locale),
    bannerUrl: dto.banner_url,
    categoryName: dto.category_name[locale],
    ticketsSold: dto.tickets_sold,
    ticketsIssued: dto.tickets_issued,
    grossAmount: dto.gross_amount,
    currency: dto.currency,
    settlementStatus: dto.settlement_status,
    nextAction: dto.next_action,
  }));
}
