import { eventDetailPath, ROUTES, ticketDetailPath } from "@/config/routes";
import type { AppLocale } from "@/i18n/routing";
import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type { ApiResponse, PaginationMeta } from "@/lib/api/types";
import type { InAppNotificationDto } from "@/types/notification";
import { readMockCookie } from "./mock-utils";
import { mockGetCurrentAccount } from "./session.mock";

// Set tickeasy_mock_notifications to empty, error, read-error or slow for dev review.
const SCENARIO_COOKIE = "tickeasy_mock_notifications";
const STORAGE_KEY = "tickeasy_mock_notification_reads";
const ORDER_ID = "b7f1c2a0-0001-4d1e-9a10-000000000001";
const TICKET_ID = "b7f1c2a0-0001-4d1e-9a10-000000000001";

interface NotificationSeed extends Omit<InAppNotificationDto, "title" | "body"> {
  title: Record<AppLocale, string>;
  body: Record<AppLocale, string>;
}

const SEEDS: NotificationSeed[] = [
  {
    id: "0c9a7d52-61b4-4f0e-8d0b-5e2a1c3f7b90", type: "ORDER",
    title: { vi: "Thanh toán thành công", en: "Payment successful" },
    body: { vi: "Đơn hàng đêm nhạc Rock mùa thu đã được thanh toán. Vé đã có trong mục Vé của tôi.", en: "Your Autumn Rock concert order has been paid. Your tickets are available in My tickets." },
    link_url: ROUTES.orders, ref_type: "ORDER", ref_id: ORDER_ID,
    read_at: null, created_at: "2026-10-20T02:30:00Z",
  },
  {
    id: "5d1e8f20-7a3c-4b6d-9e1f-0a2b3c4d5e6f", type: "EVENT",
    title: { vi: "Thay đổi giờ diễn", en: "Event time changed" },
    body: { vi: "Đêm nhạc Trịnh Công Sơn 2026 bắt đầu lúc 20:00 thay vì 19:30. Vui lòng kiểm tra lại lịch diễn trước khi đến.", en: "Trịnh Công Sơn 2026 starts at 8:00 PM instead of 7:30 PM. Please check the updated schedule before arriving." },
    link_url: eventDetailPath("dem-nhac-trinh-cong-son-2026"), ref_type: "EVENT", ref_id: null,
    read_at: null, created_at: "2026-10-19T09:00:00Z",
  },
  {
    id: "9f8e7d6c-5b4a-4321-8fed-cba987654321", type: "EVENT",
    title: { vi: "Nhắc lịch trước 24 giờ", en: "Your event is in 24 hours" },
    body: { vi: "Đêm nhạc Rock mùa thu diễn ra vào ngày mai. Cổng mở lúc 18:00. Chuẩn bị mã QR trong vé để vào cổng.", en: "Autumn Rock concert takes place tomorrow. Gates open at 6:00 PM. Have your ticket QR code ready for entry." },
    link_url: ticketDetailPath(TICKET_ID), ref_type: "EVENT", ref_id: null,
    read_at: null, created_at: "2026-10-19T03:00:00Z",
  },
  {
    id: "1f8e7d6c-5b4a-4321-8fed-cba987654321", type: "ORDER",
    title: { vi: "Đã hoàn tiền vé", en: "Ticket refunded" },
    body: { vi: "Tiền vé suất diễn bị hủy đã được hoàn về phương thức thanh toán ban đầu. Xem trạng thái hoàn tiền trong đơn hàng.", en: "Your cancelled session ticket has been refunded to the original payment method. View the refund status in your order." },
    link_url: ROUTES.orders, ref_type: "ORDER", ref_id: ORDER_ID,
    read_at: null, created_at: "2026-10-18T08:00:00Z",
  },
  {
    id: "2f8e7d6c-5b4a-4321-8fed-cba987654321", type: "EVENT",
    title: { vi: "Hướng dẫn vào cổng từ ban tổ chức", en: "Entry instructions from the organizer" },
    body: { vi: "Ban tổ chức đêm nhạc Rock mùa thu: vui lòng đến cổng A, mang theo giấy tờ tùy thân và không mang chai thủy tinh vào khu vực biểu diễn.", en: "Autumn Rock concert organizer: use gate A, bring your identity document and leave glass bottles outside the venue." },
    link_url: ticketDetailPath(TICKET_ID), ref_type: "EVENT", ref_id: null,
    read_at: null, created_at: "2026-10-17T08:00:00Z",
  },
  {
    id: "3f8e7d6c-5b4a-4321-8fed-cba987654321", type: "EVENT",
    title: { vi: "Cập nhật địa điểm sự kiện", en: "Event venue updated" },
    body: { vi: "Đêm nhạc Trịnh Công Sơn 2026 có cập nhật địa điểm. Xem địa chỉ mới trên trang sự kiện.", en: "The venue for Trịnh Công Sơn 2026 has been updated. View the new address on the event page." },
    link_url: eventDetailPath("dem-nhac-trinh-cong-son-2026"), ref_type: "EVENT", ref_id: null,
    read_at: "2026-10-16T09:00:00Z", created_at: "2026-10-16T08:00:00Z",
  },
  {
    id: "4f8e7d6c-5b4a-4321-8fed-cba987654321", type: "ORDER",
    title: { vi: "Vé đã được phát hành", en: "Your tickets are ready" },
    body: { vi: "Vé đêm nhạc Rock mùa thu đã được phát hành. Bạn có thể xem thông tin vé và mã QR trong Vé của tôi.", en: "Your Autumn Rock concert tickets are ready. View ticket details and QR codes in My tickets." },
    link_url: ticketDetailPath(TICKET_ID), ref_type: "ORDER", ref_id: ORDER_ID,
    read_at: "2026-10-15T10:00:00Z", created_at: "2026-10-15T08:00:00Z",
  },
];

function assertAvailable(isMutation = false) {
  const scenario = readMockCookie(SCENARIO_COOKIE);
  if (!navigator.onLine || scenario === "error" || (isMutation && scenario === "read-error")) {
    throw new ApiError(API_ERROR_CODES.network, "Notification gateway unavailable", 0);
  }
}

function readReceipts(): { key: string; receipts: Record<string, string> } {
  const { data: account } = mockGetCurrentAccount();
  const key = `${STORAGE_KEY}:${account.id}`;
  return { key, receipts: JSON.parse(sessionStorage.getItem(key) ?? "{}") as Record<string, string> };
}

function notifications(locale: AppLocale): InAppNotificationDto[] {
  const { receipts } = readReceipts();
  if (readMockCookie(SCENARIO_COOKIE) === "empty") return [];
  return SEEDS.map((seed) => ({ ...seed, title: seed.title[locale], body: seed.body[locale], read_at: receipts[seed.id] ?? seed.read_at }));
}

/** Mock notification latency, including the slow-loading review scenario. */
export function mockNotificationsLatencyMs(): number | undefined {
  return readMockCookie(SCENARIO_COOKIE) === "slow" ? 3000 : undefined;
}

/** Mock of the paginated buyer notification inbox; latest first. */
export function mockGetNotifications(page: number, pageSize: number, locale: AppLocale, unreadOnly = false): ApiResponse<InAppNotificationDto[], PaginationMeta> {
  assertAvailable();
  const rows = notifications(locale).filter((item) => !unreadOnly || item.read_at === null);
  const start = (page - 1) * pageSize;
  return { data: rows.slice(start, start + pageSize), meta: { total: rows.length, page, page_size: pageSize, has_next: start + pageSize < rows.length } };
}

/** Mock of the unread-count request, from the same inbox and read receipts. */
export function mockGetUnreadNotifications(pageSize: number) { return mockGetNotifications(1, pageSize, "vi", true); }

/** Persists one receipt, or all unread receipts, isolated by signed-in account. */
export function mockMarkNotificationsRead(id: string | null): ApiResponse<null> {
  assertAvailable(true);
  const { key, receipts } = readReceipts();
  const readAt = new Date().toISOString();
  for (const item of notifications("vi")) {
    if ((id === null || item.id === id) && item.read_at === null) receipts[item.id] = readAt;
  }
  sessionStorage.setItem(key, JSON.stringify(receipts));
  return { data: null, meta: {} };
}
