import { ADMIN_SEARCH_LIMIT_PER_TYPE } from "@/config/admin";
import {
  adminEventReviewPath,
  adminOrganizationPath,
  adminUserPath,
} from "@/config/admin-routes";
import { API_PATHS, IS_MOCK_API } from "@/config/api";
import type { AppLocale } from "@/i18n/routing";
import { apiRequest } from "@/lib/api/client";
import {
  mockAdminSearch,
  mockGetCurrentPlatformStaff,
  mockGetQueueCounts,
} from "@/mocks/admin.mock";
import { withMockLatency } from "@/mocks/mock-utils";
import type {
  AdminSearchDto,
  AdminSearchGroup,
  PlatformStaff,
  PlatformStaffDto,
  QueueCounts,
  QueueCountsDto,
} from "@/types/admin";

function toPlatformStaff(dto: PlatformStaffDto): PlatformStaff {
  return {
    accountId: dto.account_id,
    email: dto.email,
    name: dto.display_name ?? dto.full_name ?? dto.email,
    roleCode: dto.role_code,
  };
}

function toQueueCounts(dto: QueueCountsDto): QueueCounts {
  return {
    organizerApplications: dto.organizer_applications,
    legalChanges: dto.legal_changes,
    eventReviews: dto.event_reviews,
  };
}

/**
 * Turns the search payload into display groups, in the order users, organizations, events,
 * orders; empty groups are dropped. Orders open their buyer, since the admin area has no order
 * screen and admins may not edit orders (business rule 7.1).
 */
function toSearchGroups(dto: AdminSearchDto, locale: AppLocale): AdminSearchGroup[] {
  const groups: AdminSearchGroup[] = [
    {
      id: "users",
      items: dto.users.map((user) => ({
        id: `users:${user.id}`,
        type: "users",
        title: user.display_name ?? user.full_name ?? user.email,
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
        title: org.legal_name,
        titleIsCode: false,
        details: [
          { label: "organization", value: org.display_name, isCode: false },
          ...(org.tax_code ? [{ label: "taxCode" as const, value: org.tax_code, isCode: true }] : []),
        ],
        href: adminOrganizationPath(org.id),
      })),
    },
    {
      id: "events",
      items: dto.events.map((event) => ({
        id: `events:${event.id}`,
        type: "events",
        title: event.name[locale],
        titleIsCode: false,
        details: [
          { label: "organization", value: event.organization_name, isCode: false },
          { label: "eventCode", value: event.id, isCode: true },
        ],
        href: adminEventReviewPath(event.id),
      })),
    },
    {
      id: "orders",
      items: dto.orders.map((order) => ({
        id: `orders:${order.id}`,
        type: "orders",
        title: order.id,
        titleIsCode: true,
        details: [
          { label: "event", value: order.event_name[locale], isCode: false },
          ...(order.contact_email
            ? [{ label: "buyer" as const, value: order.contact_email, isCode: false }]
            : []),
        ],
        href: adminUserPath(order.buyer_account_id),
      })),
    },
  ];
  return groups.filter((group) => group.items.length > 0);
}

/**
 * Loads the signed-in platform admin.
 * @throws ApiError `AUTH_UNAUTHENTICATED` without a session, a session-ended code, or
 *   `IDENTITY_PLATFORM_STAFF_REQUIRED` when the account has no platform role
 */
export async function fetchCurrentPlatformStaff(signal?: AbortSignal): Promise<PlatformStaff> {
  const response = IS_MOCK_API
    ? await withMockLatency(mockGetCurrentPlatformStaff, signal)
    : await apiRequest<PlatformStaffDto>(API_PATHS.currentPlatformStaff, { signal });
  return toPlatformStaff(response.data);
}

/**
 * Pending and overdue counts of the review queues shown in the sidebar.
 * @throws ApiError when the call failed
 */
export async function fetchAdminQueueCounts(signal?: AbortSignal): Promise<QueueCounts> {
  const response = IS_MOCK_API
    ? await withMockLatency(mockGetQueueCounts, signal)
    : await apiRequest<QueueCountsDto>(API_PATHS.adminQueueCounts, { signal });
  return toQueueCounts(response.data);
}

/**
 * Global admin search across users, organizations, events and orders.
 * @param term trimmed search term
 * @param signal aborts the request when a newer term replaces it
 * @throws ApiError when the call failed
 */
export async function searchAdmin({
  term,
  locale,
  signal,
}: {
  term: string;
  locale: AppLocale;
  signal?: AbortSignal;
}): Promise<AdminSearchGroup[]> {
  const query = new URLSearchParams({ q: term, limit: String(ADMIN_SEARCH_LIMIT_PER_TYPE) });
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockAdminSearch(term), signal)
    : await apiRequest<AdminSearchDto>(`${API_PATHS.adminSearch}?${query}`, {
        signal,
        headers: { "Accept-Language": locale },
      });
  return toSearchGroups(response.data, locale);
}
