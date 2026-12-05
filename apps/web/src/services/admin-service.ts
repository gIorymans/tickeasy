import { ADMIN_SEARCH_LIMIT_PER_TYPE } from "@/config/admin";
import {
  adminLegalChangePath,
  adminOrganizationPath,
  adminOrganizerApplicationPath,
  adminUserPath,
} from "@/config/admin-routes";
import { API_PATHS } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import type { SpringPageDto } from "@/lib/api/types";
import { identityDataRequest } from "@/lib/identity/client";
import { fetchAdminEventReviewCounts } from "@/services/admin-event-submission-service";
import type {
  AdminEventFeeSummaryResponse,
  CatalogFeeSource,
  LockedFeeRateDto,
  AdminOrganizationSummaryApiDto,
  AdminSearchDto,
  AdminSearchGroup,
  CreateFeeRateOverrideRequest,
  DefaultFeeRateResponse,
  FeeRateChangeResponse,
  FeeRateChangesInput,
  FeeRateEventDto,
  FeeRateHistoryApiDto,
  FeeRateHistoryEntryDto,
  FeeRateHistoryQueryParams,
  FeeRateOrganizationDto,
  FeeRateOverridesQueryParams,
  FeeRateOverviewDto,
  FeeRateOverrideResponse,
  FeeRateScope,
  FeeRateSettingDto,
  PlatformStaff,
  PlatformStaffDto,
  QueueCount,
  QueueCountDto,
  QueueCounts,
  QueueCountsDto,
  UpdateDefaultFeeRateRequest,
  UpdateFeeRateOverrideRequest,
} from "@/types/admin";
import { FeeRateSaveError } from "@/lib/admin/fee-rate";
import { fetchAccountNames } from "@/services/admin-directory-service";

function toPlatformStaff(dto: PlatformStaffDto): PlatformStaff {
  return {
    accountId: dto.accountId,
    email: dto.email,
    name: dto.displayName ?? dto.fullName ?? dto.email,
    // Identity answers 403 instead of a staff record without any platform role.
    roleCode: dto.roles[0]?.code ?? "PLATFORM_ADMIN",
  };
}

function toQueueCount(dto: QueueCountDto): QueueCount {
  return { pending: dto.pending, overdue: dto.overdue };
}

function toQueueCounts(dto: QueueCountsDto): QueueCounts {
  return {
    organizerApplications: toQueueCount(dto.organizerApplications),
    legalChanges: toQueueCount(dto.organizationChangeRequests),
  };
}

/**
 * Turns the search payload into display groups, in the order users, organizations, legal changes;
 * empty groups are dropped. An organization still under review opens its application, an approved
 * one opens the organization page.
 */
function toSearchGroups(dto: AdminSearchDto): AdminSearchGroup[] {
  const groups: AdminSearchGroup[] = [
    {
      id: "users",
      items: dto.users.map((user) => ({
        id: `users:${user.id}`,
        type: "users",
        title: user.displayName ?? user.fullName ?? user.email,
        titleIsCode: false,
        details: [{ label: "email", value: user.email, isCode: false }],
        href: adminUserPath(user.id),
      })),
    },
    {
      id: "organizations",
      items: dto.organizations.map((org) => ({
        id: `organizations:${org.id}`,
        type: "organizations",
        title: org.legalName ?? org.displayName ?? org.id,
        titleIsCode: false,
        details: [
          ...(org.displayName ? [{ label: "organization" as const, value: org.displayName, isCode: false }] : []),
          ...(org.taxCode ? [{ label: "taxCode" as const, value: org.taxCode, isCode: true }] : []),
        ],
        href:
          org.verificationStatus === "APPROVED"
            ? adminOrganizationPath(org.id)
            : adminOrganizerApplicationPath(org.id),
      })),
    },
    {
      id: "legalChanges",
      items: dto.organizationChangeRequests.map((change) => ({
        id: `legalChanges:${change.id}`,
        type: "legalChanges",
        title: change.organizationName ?? change.organizationId,
        titleIsCode: false,
        details: [{ label: "recordCode", value: change.id, isCode: true }],
        href: adminLegalChangePath(change.id),
      })),
    },
  ];
  return groups.filter((group) => group.items.length > 0);
}

/**
 * Loads the signed-in platform admin.
 * @throws ApiError `ERR_UNAUTHORIZED` without a session, a session-ended code, or
 *   `IDENTITY_PLATFORM_STAFF_REQUIRED` when the account is not active platform staff
 */
export async function fetchCurrentPlatformStaff(signal?: AbortSignal): Promise<PlatformStaff> {
  const dto = await identityDataRequest<PlatformStaffDto>(API_PATHS.currentPlatformStaff, { signal });
  return toPlatformStaff(dto);
}

/**
 * Pending and overdue counts of the review queues shown in the sidebar.
 * @throws ApiError when the call failed
 */
export async function fetchAdminQueueCounts(signal?: AbortSignal): Promise<QueueCounts> {
  // A Catalog failure only hides the event review badge; the Identity queues still show.
  const eventReviews = fetchAdminEventReviewCounts(signal)
    .then((reviewCounts) => ({
      pending: reviewCounts.eventSubmissions.pending + reviewCounts.eventChangeRequests.pending,
      overdue: reviewCounts.eventSubmissions.overdue + reviewCounts.eventChangeRequests.overdue,
    }))
    .catch(() => null);
  const [dto, eventCounts] = await Promise.all([
    identityDataRequest<QueueCountsDto>(API_PATHS.adminQueueCounts, { signal }),
    eventReviews,
  ]);
  const counts = toQueueCounts(dto);
  return eventCounts === null ? counts : { ...counts, eventReviews: eventCounts };
}

/**
 * Global admin search across accounts, organizer applications, organizations and change requests.
 * @param term trimmed search term of at least two characters
 * @param signal aborts the request when a newer term replaces it
 * @throws ApiError when the call failed
 */
export async function searchAdmin({
  term,
  signal,
}: {
  term: string;
  signal?: AbortSignal;
}): Promise<AdminSearchGroup[]> {
  const query = new URLSearchParams({ q: term, limit: String(ADMIN_SEARCH_LIMIT_PER_TYPE) });
  const dto = await identityDataRequest<AdminSearchDto>(`${API_PATHS.adminSearch}?${query}`, { signal });
  return toSearchGroups(dto);
}

// ============================================================================
// Catalog Sprint 2: Fee Rates and Overrides (API 24 - 29)
// ============================================================================

/**
 * API 24: GET /api/v1/admin/fee-rates/default
 * Loads the platform-wide default fee rate and finance configuration.
 */
export async function fetchDefaultFeeRate(signal?: AbortSignal): Promise<DefaultFeeRateResponse> {
  const response = await apiRequest<DefaultFeeRateResponse>(API_PATHS.adminFeeRatesDefault, {
    method: "GET",
    signal,
  });
  return response.data;
}

/**
 * API 25: PUT /api/v1/admin/fee-rates/default
 * Updates the platform-wide default fee rate.
 */
export async function updateDefaultFeeRate(input: UpdateDefaultFeeRateRequest): Promise<DefaultFeeRateResponse> {
  const response = await apiRequest<DefaultFeeRateResponse>(API_PATHS.adminFeeRatesDefault, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return response.data;
}

/**
 * API 26: GET /api/v1/admin/fee-rates/overrides
 * Lists organization and event fee rate overrides with optional filters.
 */
export async function fetchFeeRateOverrides(
  params?: FeeRateOverridesQueryParams,
  signal?: AbortSignal,
): Promise<SpringPageDto<FeeRateOverrideResponse>> {
  const query = new URLSearchParams();
  if (params?.scope) query.set("scope", params.scope);
  if (params?.targetId) query.set("targetId", params.targetId);
  if (params?.page !== undefined) query.set("page", String(params.page));
  if (params?.size !== undefined) query.set("size", String(params.size));

  const path = query.toString() ? `${API_PATHS.adminFeeRateOverrides}?${query}` : API_PATHS.adminFeeRateOverrides;
  const response = await apiRequest<SpringPageDto<FeeRateOverrideResponse>>(path, {
    method: "GET",
    signal,
  });
  return response.data;
}

/**
 * API 27: POST /api/v1/admin/fee-rates/overrides
 * Creates a new fee rate override for an organization or an unapproved event.
 */
export async function createFeeRateOverride(input: CreateFeeRateOverrideRequest): Promise<FeeRateOverrideResponse> {
  const response = await apiRequest<FeeRateOverrideResponse>(API_PATHS.adminFeeRateOverrides, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return response.data;
}

/**
 * API 28: PUT /api/v1/admin/fee-rates/overrides/{overrideId}
 * Updates an existing fee rate override.
 */
export async function updateFeeRateOverride(
  overrideId: string,
  input: UpdateFeeRateOverrideRequest,
): Promise<FeeRateOverrideResponse> {
  const response = await apiRequest<FeeRateOverrideResponse>(API_PATHS.adminFeeRateOverride(overrideId), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return response.data;
}

/**
 * API 29: DELETE /api/v1/admin/fee-rates/overrides/{overrideId}
 * Soft deletes a fee rate override.
 */
export async function deleteFeeRateOverride(overrideId: string): Promise<void> {
  await apiRequest<void>(API_PATHS.adminFeeRateOverride(overrideId), {
    method: "DELETE",
  });
}

const LOCKED_FEE_SOURCES: Record<CatalogFeeSource, FeeRateScope> = {
  EVENT_OVERRIDE: "EVENT",
  ORGANIZATION_OVERRIDE: "ORGANIZATION",
  PLATFORM_DEFAULT: "PLATFORM",
};

const EVENT_PAGE_SIZE = 100;
/** Latest changes read for the history table. */
const FEE_HISTORY_SIZE = 100;
/** The platform group also records the gateway fee, which this screen does not show. */
const PLATFORM_RATE_KEY = "defaultFeeRateBp";

/** Every event on the platform, or of one organization, across all pages. */
export async function fetchAllAdminEvents(signal?: AbortSignal, organizationId?: string): Promise<AdminEventFeeSummaryResponse[]> {
  const filter = organizationId ? `&orgId=${encodeURIComponent(organizationId)}` : "";
  const fetchPage = async (page: number) =>
    (await apiRequest<SpringPageDto<AdminEventFeeSummaryResponse>>(`${API_PATHS.adminEvents}?page=${page}&size=${EVENT_PAGE_SIZE}${filter}`, { signal })).data;
  const first = await fetchPage(0);
  const rest = await Promise.all(Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, index) => fetchPage(index + 1)));
  return [first, ...rest].flatMap((page) => page.content);
}

/** The rate frozen at the first approval; null while the event can still get its own rate. */
function lockedFeeOf(event: AdminEventFeeSummaryResponse): LockedFeeRateDto | null {
  const lockedAt = event.feeLockedAt ?? event.firstApprovedAt;
  if (!lockedAt || event.feeRateBp === null || !event.feeSource) return null;
  return { rate_bp: event.feeRateBp, source: LOCKED_FEE_SOURCES[event.feeSource], locked_at: lockedAt };
}

/**
 * API 30 (b4): GET /api/v1/admin/fee-rates/history
 * Real fee rate changes written on every default/override change, newest first.
 */
export async function fetchFeeRateHistory(
  params?: FeeRateHistoryQueryParams,
  signal?: AbortSignal,
): Promise<SpringPageDto<FeeRateHistoryApiDto>> {
  const query = new URLSearchParams();
  if (params?.scope) query.set("scope", params.scope);
  if (params?.targetId) query.set("targetId", params.targetId);
  if (params?.page !== undefined) query.set("page", String(params.page));
  if (params?.size !== undefined) query.set("size", String(params.size));

  const path = query.toString() ? `${API_PATHS.adminFeeRateHistory}?${query}` : API_PATHS.adminFeeRateHistory;
  const response = await apiRequest<SpringPageDto<FeeRateHistoryApiDto>>(path, {
    method: "GET",
    signal,
  });
  return response.data;
}

/** One saved override as the screen's setting: rate, note, when it took effect and who saved it. */
function toFeeRateSetting(override: FeeRateOverrideResponse): FeeRateSettingDto {
  return {
    rate_bp: override.feeRateBp,
    note: override.reason,
    effective_at: override.effectiveFrom,
    updated_by: override.updatedBy ? { account_id: override.updatedBy, name: override.updatedBy } : null,
  };
}

/**
 * Adapter combining API 24 (Default), API 26 (Overrides), b4 (History), the Identity organization
 * list and the Catalog admin event list into FeeRateOverviewDto.
 */
export async function fetchFeeRateOverview(signal?: AbortSignal): Promise<FeeRateOverviewDto> {
  const [defaultRes, overridesRes, organizationsRes, adminEvents, changes] = await Promise.all([
    fetchDefaultFeeRate(signal),
    fetchFeeRateOverrides({ page: 0, size: 100 }, signal),
    identityDataRequest<SpringPageDto<AdminOrganizationSummaryApiDto>>(
      `${API_PATHS.adminOrganizations}?page=0&size=100`,
      { signal },
    ).catch(() => null),
    fetchAllAdminEvents(signal),
    apiRequest<SpringPageDto<FeeRateChangeResponse>>(`${API_PATHS.adminFeeRateHistory}?page=0&size=${FEE_HISTORY_SIZE}`, { signal }),
  ]);

  const platform: FeeRateSettingDto = {
    rate_bp: defaultRes.defaultFeeRateBp,
    note: null,
    effective_at: defaultRes.updatedAt,
    updated_by: defaultRes.updatedBy ? { account_id: defaultRes.updatedBy, name: defaultRes.updatedBy } : null,
  };

  const orgOverrides = overridesRes.content.filter((item) => item.scope === "ORGANIZATION");
  const eventOverrides = overridesRes.content.filter((item) => item.scope === "EVENT");

  const organizations: FeeRateOrganizationDto[] = (organizationsRes?.content ?? []).map((org) => {
    const override = orgOverrides.find((item) => item.targetId === org.id);
    return {
      id: org.id,
      legal_name: org.legalName,
      display_name: org.displayName ?? org.legalName,
      override: override ? toFeeRateSetting(override) : null,
    };
  });

  // Include any organization override from backend not present in the fetched organizations page
  orgOverrides.forEach((override) => {
    if (!organizations.some((org) => org.id === override.targetId)) {
      organizations.push({
        id: override.targetId,
        legal_name: override.targetId,
        display_name: override.targetId,
        override: toFeeRateSetting(override),
      });
    }
  });

  const orgNameById = new Map(organizations.map((org) => [org.id, org.display_name]));

  const events: FeeRateEventDto[] = adminEvents.map((row) => {
    const override = eventOverrides.find((item) => item.targetId === row.id);
    return {
      id: row.id,
      name: row.name.vi || row.name.en || row.slug,
      organization_id: row.orgId,
      organization_name: orgNameById.get(row.orgId) ?? row.orgId,
      override: override ? toFeeRateSetting(override) : null,
      locked: lockedFeeOf(row),
    };
  });

  // Include any event override from backend not present in the event list (a deleted event)
  eventOverrides.forEach((override) => {
    if (!events.some((event) => event.id === override.targetId)) {
      events.push({
        id: override.targetId,
        name: override.targetId,
        organization_id: "",
        organization_name: "",
        override: toFeeRateSetting(override),
        locked: null,
      });
    }
  });

  const targetName = (change: FeeRateChangeResponse) => {
    if (change.scope === "PLATFORM") return null;
    const name =
      change.scope === "ORGANIZATION"
        ? organizations.find((org) => org.id === change.targetId)?.display_name
        : events.find((event) => event.id === change.targetId)?.name;
    return name ?? change.targetId;
  };
  const actors = await fetchAccountNames(changes.data.content.map((change) => change.actor?.accountId));
  const actorName = (accountId: string | undefined) => (accountId ? (actors.get(accountId) ?? accountId) : "-");
  const history: FeeRateHistoryEntryDto[] = changes.data.content
    .filter((change) => change.scope !== "PLATFORM" || change.key === PLATFORM_RATE_KEY)
    .map((change) => ({
      id: change.id,
      scope: change.scope,
      target_name: targetName(change),
      previous_bp: change.previousValue,
      new_bp: change.newValue,
      note: change.note,
      occurred_at: change.occurredAt,
      actor: { account_id: change.actor?.accountId ?? "", name: change.actor?.name ?? actorName(change.actor?.accountId) },
    }));

  return {
    platform,
    organizations,
    events,
    history,
  };
}

/**
 * Adapter saving pending changes through individual REST API calls (API 25, 27, 28, 29).
 */
export async function saveFeeRates(changes: FeeRateChangesInput): Promise<FeeRateOverviewDto> {
  const currentOverrides = await fetchFeeRateOverrides({ page: 0, size: 100 });
  const tasks: Promise<unknown>[] = [];
  const forTarget = (targetId: string, request: Promise<unknown>) =>
    request.catch((error: unknown) => {
      throw new FeeRateSaveError(targetId, error);
    });

  // 1. Platform rate change
  if (changes.platform_bp !== null) {
    tasks.push(updateDefaultFeeRate({ defaultFeeRateBp: changes.platform_bp }));
  }

  // 2. Organization overrides
  for (const org of changes.organizations) {
    const existing = currentOverrides.content.find((item) => item.scope === "ORGANIZATION" && item.targetId === org.id);
    if (org.rate_bp === null) {
      if (existing) tasks.push(forTarget(org.id, deleteFeeRateOverride(existing.id)));
    } else if (existing) {
      tasks.push(
        forTarget(org.id, updateFeeRateOverride(existing.id, {
          feeRateBp: org.rate_bp,
          reason: org.note?.trim() || "Cập nhật ghi đè phí tổ chức",
        })),
      );
    } else {
      tasks.push(
        forTarget(org.id, createFeeRateOverride({
          scope: "ORGANIZATION",
          targetId: org.id,
          feeRateBp: org.rate_bp,
          reason: org.note?.trim() || "Tạo mới ghi đè phí tổ chức",
        })),
      );
    }
  }

  // 3. Event overrides
  for (const event of changes.events) {
    const existing = currentOverrides.content.find((item) => item.scope === "EVENT" && item.targetId === event.id);
    if (event.rate_bp === null) {
      if (existing) tasks.push(forTarget(event.id, deleteFeeRateOverride(existing.id)));
    } else if (existing) {
      tasks.push(
        forTarget(event.id, updateFeeRateOverride(existing.id, {
          feeRateBp: event.rate_bp,
          reason: "Cập nhật ghi đè phí sự kiện",
        })),
      );
    } else {
      tasks.push(
        forTarget(event.id, createFeeRateOverride({
          scope: "EVENT",
          targetId: event.id,
          feeRateBp: event.rate_bp,
          reason: "Tạo mới ghi đè phí sự kiện",
        })),
      );
    }
  }

  // Every request settles before a refusal is reported, so the screen then reloads what was saved.
  const refused = (await Promise.allSettled(tasks)).find((result) => result.status === "rejected");
  if (refused) throw refused.reason;
  return await fetchFeeRateOverview();
}
