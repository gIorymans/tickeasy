import type { ApiResponse, PaginationMeta } from "@/lib/api/types";
import type { InAppNotificationDto } from "@/types/notification";

const MOCK_UNREAD_NOTIFICATIONS: InAppNotificationDto[] = [
  {
    id: "0c9a7d52-61b4-4f0e-8d0b-5e2a1c3f7b90",
    type: "ORDER",
    title: "Thanh toán thành công",
    body: "Đơn hàng TE7K2Q9 đã được thanh toán. Vé đã có trong mục Vé của tôi.",
    link_url: "/orders/0c9a7d52-61b4-4f0e-8d0b-5e2a1c3f7b90",
    ref_type: "ORDER",
    ref_id: "0c9a7d52-61b4-4f0e-8d0b-5e2a1c3f7b90",
    read_at: null,
    created_at: "2026-10-16T12:30:00Z",
  },
  {
    id: "5d1e8f20-7a3c-4b6d-9e1f-0a2b3c4d5e6f",
    type: "EVENT",
    title: "Sự kiện đổi giờ diễn",
    body: "Suất diễn ngày 18/10 bắt đầu lúc 20:00 thay vì 19:30.",
    link_url: "/my-tickets",
    ref_type: "EVENT",
    ref_id: "5d1e8f20-7a3c-4b6d-9e1f-0a2b3c4d5e6f",
    read_at: null,
    created_at: "2026-10-15T08:00:00Z",
  },
  {
    id: "9f8e7d6c-5b4a-4321-8fed-cba987654321",
    type: "EVENT",
    title: "Nhắc lịch trước 24 giờ",
    body: "Sự kiện của bạn diễn ra vào ngày mai. Cổng mở lúc 18:00.",
    link_url: "/my-tickets",
    ref_type: "EVENT",
    ref_id: "9f8e7d6c-5b4a-4321-8fed-cba987654321",
    read_at: null,
    created_at: "2026-10-17T01:00:00Z",
  },
];

/** Mock of `GET /api/v1/notifications?unread=true&page=1&page_size=1`. */
export function mockGetUnreadNotifications(
  pageSize: number,
): ApiResponse<InAppNotificationDto[], PaginationMeta> {
  return {
    data: MOCK_UNREAD_NOTIFICATIONS.slice(0, pageSize),
    meta: {
      total: MOCK_UNREAD_NOTIFICATIONS.length,
      page: 1,
      page_size: pageSize,
      has_next: MOCK_UNREAD_NOTIFICATIONS.length > pageSize,
    },
  };
}
