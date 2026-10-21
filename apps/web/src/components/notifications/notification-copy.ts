import type { AppLocale } from "@/i18n/routing";

const vi = {
  title: "Thông báo", intro: "Cập nhật về đơn hàng, lịch diễn và vé của bạn.",
  unread: (count: number) => `${count} thông báo chưa đọc`, caughtUp: "Bạn đã đọc tất cả thông báo.",
  markAll: "Đánh dấu tất cả đã đọc", marking: "Đang đánh dấu…", markOne: "Đánh dấu đã đọc",
  read: "Đã đọc", unreadLabel: "Chưa đọc", loading: "Đang tải thông báo…", loadMore: "Xem thêm thông báo",
  empty: "Chưa có thông báo", emptyHint: "Thông tin về đơn hàng, lịch diễn và hoàn tiền sẽ xuất hiện ở đây.",
  search: "Tìm sự kiện", loadError: "Không tải được thông báo. Vui lòng thử lại.",
  moreError: "Không tải được thông báo tiếp theo. Danh sách hiện tại vẫn được giữ lại.",
  updateError: "Chưa lưu được trạng thái đã đọc. Vui lòng thử lại.", retry: "Thử lại",
  viewAll: "Xem tất cả thông báo", close: "Đóng thông báo",
  refreshedError: "Chưa cập nhật được thông báo mới. Bạn đang xem danh sách đã tải trước đó.",
};
const en: typeof vi = {
  title: "Notifications", intro: "Updates about your orders, events and tickets.",
  unread: (count) => `${count} unread ${count === 1 ? "notification" : "notifications"}`, caughtUp: "You've read all your notifications.",
  markAll: "Mark all as read", marking: "Marking as read…", markOne: "Mark as read", read: "Read", unreadLabel: "Unread",
  loading: "Loading notifications…", loadMore: "Load more notifications", empty: "No notifications yet",
  emptyHint: "Order, event and refund updates will appear here.", search: "Find events",
  loadError: "Couldn't load notifications. Please try again.", moreError: "Couldn't load more notifications. Your current list is still available.",
  updateError: "Couldn't save the read status. Please try again.", retry: "Try again", viewAll: "View all notifications", close: "Close notifications",
  refreshedError: "Couldn't refresh notifications. You're viewing the previously loaded list.",
};

/** Localized labels for the buyer notification inbox. */
export function notificationCopy(locale: AppLocale) { return locale === "en" ? en : vi; }
