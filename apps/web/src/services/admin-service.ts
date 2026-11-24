import { ADMIN_SEARCH_LIMIT_PER_TYPE } from "@/config/admin";
import {
  adminLegalChangePath,
  adminOrganizationPath,
  adminOrganizerApplicationPath,
  adminUserPath,
} from "@/config/admin-routes";
import { API_PATHS, isMockApiDomain } from "@/config/api";
import { identityDataRequest } from "@/lib/identity/client";
import { fetchEventSubmissionPendingCount } from "@/services/admin-event-submission-service";
import type {
  AdminSearchDto,
  AdminSearchGroup,
  PlatformStaff,
  PlatformStaffDto,
  QueueCount,
  QueueCountDto,
  QueueCounts,
  QueueCountsDto,
} from "@/types/admin";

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
  const eventReviews = isMockApiDomain("admin-event-reviews")
    ? Promise.resolve(null)
    : fetchEventSubmissionPendingCount(signal).catch(() => null);
  const [dto, eventPending] = await Promise.all([
    identityDataRequest<QueueCountsDto>(API_PATHS.adminQueueCounts, { signal }),
    eventReviews,
  ]);
  const counts = toQueueCounts(dto);
  return eventPending === null ? counts : { ...counts, eventReviews: { pending: eventPending, overdue: 0 } };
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
