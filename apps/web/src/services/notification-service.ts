import { API_PATHS, isMockApiDomain } from "@/config/api";
import { apiRequest } from "@/lib/api/client";
import type { ApiResponse, PaginationMeta, SpringPageDto } from "@/lib/api/types";
import { withMockLatency } from "@/mocks/mock-utils";
import { mockGetNotifications, mockGetUnreadNotifications, mockMarkNotificationsRead, mockNotificationsLatencyMs } from "@/mocks/notifications.mock";
import type { AppLocale } from "@/i18n/routing";
import type { ApiNotification, InAppNotificationDto } from "@/types/notification";

function toNotification(item: ApiNotification): InAppNotificationDto {
  return {
    id: item.id,
    type: item.type,
    title: item.title,
    body: item.body,
    link_url: item.linkUrl,
    ref_type: item.refType,
    ref_id: item.refId,
    read_at: item.readAt,
    created_at: item.createdAt,
  };
}

/**
 * Counts unread in-app notifications with the `totalElements` of `GET /notifications?unread=true`,
 * asking for a single item to keep the payload small.
 * @throws ApiError when the request fails
 */
export async function fetchUnreadNotificationCount(): Promise<number> {
  if (isMockApiDomain("notifications")) {
    return (await withMockLatency(() => mockGetUnreadNotifications(1))).meta.total;
  }
  const response = await apiRequest<SpringPageDto<ApiNotification>>(`${API_PATHS.notifications}?unread=true&page=0&size=1`);
  return response.data.totalElements;
}

/**
 * GET /notifications: one page, newest first. The page is 1-based on screen and 0-based on the wire.
 * @throws ApiError on network, session or gateway failure
 */
export async function fetchNotifications(
  page: number,
  pageSize: number,
  locale: AppLocale,
  signal?: AbortSignal,
): Promise<ApiResponse<InAppNotificationDto[], PaginationMeta>> {
  if (isMockApiDomain("notifications")) {
    return withMockLatency(() => mockGetNotifications(page, pageSize, locale), signal, mockNotificationsLatencyMs());
  }
  const response = await apiRequest<SpringPageDto<ApiNotification>>(
    `${API_PATHS.notifications}?page=${page - 1}&size=${pageSize}`,
    { signal },
  );
  const { content, totalElements, totalPages, size } = response.data;
  return {
    data: content.map(toNotification),
    meta: { total: totalElements, page, page_size: size, has_next: page < totalPages },
  };
}

/**
 * Marks one notification (`PATCH /notifications/{id}`) or the whole inbox (`PATCH /notifications`)
 * as read; both are idempotent.
 * @throws ApiError if the read receipt could not be saved
 */
export async function markNotificationsRead(id: string | null): Promise<void> {
  if (isMockApiDomain("notifications")) {
    await withMockLatency(() => mockMarkNotificationsRead(id));
    return;
  }
  await apiRequest<unknown>(`${API_PATHS.notifications}${id ? `/${encodeURIComponent(id)}` : ""}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ read: true }),
  });
}
