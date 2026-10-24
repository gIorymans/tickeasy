import { API_PATHS, IS_MOCK_API } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import type { PaginationMeta } from "@/lib/api/types";
import { withMockLatency } from "@/mocks/mock-utils";
import { mockGetNotifications, mockGetUnreadNotifications, mockMarkNotificationsRead, mockNotificationsLatencyMs } from "@/mocks/notifications.mock";
import type { AppLocale } from "@/i18n/routing";
import type { InAppNotificationDto } from "@/types/notification";

/**
 * Counts unread in-app notifications using the standard pagination `meta.total`,
 * fetching a single item to keep the payload small.
 * @throws ApiError when the request fails
 */
export async function fetchUnreadNotificationCount(): Promise<number> {
  const pageSize = 1;
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetUnreadNotifications(pageSize))
    : await apiRequest<InAppNotificationDto[], PaginationMeta>(
        `${API_PATHS.notifications}?unread=true&page=1&page_size=${pageSize}`,
      );
  return response.meta.total;
}

/**
 * Reads one page, newest first. Gateway contract assumed until notifications API is available.
 * @throws ApiError on network, session or gateway failure
 */
export async function fetchNotifications(page: number, pageSize: number, locale: AppLocale, signal?: AbortSignal) {
  return IS_MOCK_API
    ? withMockLatency(() => mockGetNotifications(page, pageSize, locale), signal, mockNotificationsLatencyMs())
    : apiRequest<InAppNotificationDto[], PaginationMeta>(
        `${API_PATHS.notifications}?page=${page}&page_size=${pageSize}`,
        { signal, headers: { "Accept-Language": locale } },
      );
}

/**
 * Marks one notification, or the entire inbox, as read. Assumed idempotent Gateway contract:
 * PATCH /notifications/{id} or PATCH /notifications with { read: true }.
 * @throws ApiError if the read receipt could not be saved
 */
export async function markNotificationsRead(id: string | null): Promise<void> {
  if (IS_MOCK_API) await withMockLatency(() => mockMarkNotificationsRead(id));
  else await apiRequest<null>(`${API_PATHS.notifications}${id ? `/${encodeURIComponent(id)}` : ""}`, {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ read: true }),
  });
}
