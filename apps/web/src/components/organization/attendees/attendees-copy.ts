"use client";

import { useLocale } from "next-intl";

const vi = {
    title: "Người tham dự",
    intro: "Tra cứu vé và theo dõi thời điểm vào cổng theo từng suất diễn.",
    session: "Suất diễn",
    ticketClass: "Hạng vé",
    status: "Trạng thái vé",
    orderSearch: "Tìm theo mã đơn",
    orderPlaceholder: "Nhập mã đơn",
    allClasses: "Tất cả hạng vé",
    allStatuses: "Tất cả trạng thái",
    clear: "Xóa bộ lọc",
    timezone: "Giờ Việt Nam (GMT+7)",
    export: "Xuất danh sách",
    exporting: "Đang xuất danh sách...",
    privacy: "Số điện thoại và email được che một phần trong bảng và tệp CSV.",
    exportScope: "Xuất toàn bộ vé theo suất diễn và bộ lọc đang chọn.",
    exportError:
        "Chưa xuất được danh sách. Hãy thử xuất lại; bộ lọc được giữ nguyên.",
    exported: "Đã xuất",
    tickets: "vé",
    noExport: "Không có vé phù hợp để xuất.",
    ticket: "Mã vé",
    order: "Mã đơn",
    recipient: "Người nhận",
    phone: "Số điện thoại đã che",
    email: "Email đã che",
    zone: "Phân khu",
    seat: "Ghế",
    checkedInAt: "Thời điểm vào cổng",
    table: "Danh sách vé theo suất diễn",
    missing: "Chưa cung cấp",
    unnumbered: "Không đánh số",
    notCheckedIn: "Chưa vào cổng",
    notApplicable: "Không áp dụng",
    loading: "Đang tải danh sách vé...",
    loadError:
        "Không tải được danh sách vé. Hãy thử tải lại; bộ lọc được giữ nguyên.",
    retry: "Thử lại",
    empty: "Suất diễn này chưa có vé được phát hành.",
    noResults: "Không có vé khớp với bộ lọc đang chọn.",
    reload: "Tải lại danh sách",
    noSession: "Sự kiện chưa có suất diễn để tra cứu vé.",
    cancelledSession: "Đã hủy",
    completedSession: "Đã kết thúc",
    states: {
        VALID: "Hợp lệ",
        CANCELLATION_PENDING: "Đang xử lý hủy",
        CHECKED_IN: "Đã vào cổng",
        VOIDED: "Đã hủy",
    },
};

const en: typeof vi = {
    title: "Attendees",
    intro: "Find tickets and track entry times for each session.",
    session: "Session",
    ticketClass: "Ticket class",
    status: "Ticket status",
    orderSearch: "Search by order code",
    orderPlaceholder: "Enter order code",
    allClasses: "All ticket classes",
    allStatuses: "All statuses",
    clear: "Clear filters",
    timezone: "Vietnam time (GMT+7)",
    export: "Export attendees",
    exporting: "Exporting attendees...",
    privacy:
        "Phone numbers and emails are partially masked in the table and CSV file.",
    exportScope:
        "Export all tickets matching the selected session and filters.",
    exportError:
        "The list could not be exported. Retry exporting; your filters are preserved.",
    exported: "Exported",
    tickets: "tickets",
    noExport: "There are no matching tickets to export.",
    ticket: "Ticket code",
    order: "Order code",
    recipient: "Recipient",
    phone: "Masked phone number",
    email: "Masked email",
    zone: "Zone",
    seat: "Seat",
    checkedInAt: "Entry time",
    table: "Session ticket list",
    missing: "Not provided",
    unnumbered: "Unnumbered",
    notCheckedIn: "Not checked in",
    notApplicable: "Not applicable",
    loading: "Loading tickets...",
    loadError:
        "Tickets could not be loaded. Retry loading; your filters are preserved.",
    retry: "Retry",
    empty: "No tickets have been issued for this session.",
    noResults: "No tickets match the selected filters.",
    reload: "Reload tickets",
    noSession: "This event has no sessions to look up tickets for.",
    cancelledSession: "Cancelled",
    completedSession: "Completed",
    states: {
        VALID: "Valid",
        CANCELLATION_PENDING: "Cancellation pending",
        CHECKED_IN: "Checked in",
        VOIDED: "Voided",
    },
};

/** Match the workspace locale without mixing languages on one screen. */
export function useAttendeesCopy() {
    return useLocale() === "en" ? en : vi;
}
