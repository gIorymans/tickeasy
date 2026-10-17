import { API_PATHS, IS_MOCK_API } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import type { PaginationMeta } from "@/lib/api/types";
import { withMockLatency } from "@/mocks/mock-utils";
import { mockGetUnreadNotifications } from "@/mocks/notifications.mock";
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
