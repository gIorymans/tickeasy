"use client";

import { useLocale } from "next-intl";

const vi = {
  title: "Suất diễn", intro: "Thêm lịch diễn và khung soát vé cho từng suất. Người mua sẽ chọn một suất khi đặt vé.",
  timezone: "Giờ Việt Nam, GMT+7", count: "suất diễn", session: "Suất", add: "Thêm suất diễn", edit: "Sửa suất diễn", collapse: "Thu gọn", duplicate: "Nhân bản", remove: "Xóa suất diễn", empty: "Chưa có suất diễn nào. Thêm suất diễn đầu tiên.",
  startsAt: "Bắt đầu", endsAt: "Kết thúc", checkinOpensAt: "Mở soát vé", checkinClosesAt: "Đóng soát vé", checkin: "Khung soát vé",
  suggestion: "Khi chọn giờ bắt đầu, gợi ý mở soát vé trước 2 giờ và đóng sau 30 phút. Bạn có thể điều chỉnh từng suất.",
  required: "Chọn ngày và giờ.", startInPast: "Giờ bắt đầu phải ở tương lai.", checkinOpensLate: "Giờ mở soát vé không được sau giờ bắt đầu.", checkinClosesEarly: "Giờ đóng soát vé phải sau giờ bắt đầu.", checkinClosesLate: "Giờ đóng soát vé không được quá 24 giờ sau giờ kết thúc.", endBeforeStart: "Giờ kết thúc phải sau giờ bắt đầu.", invalidCheckin: "Giờ đóng soát vé phải sau giờ mở soát vé.",
  overlap: "Suất này trùng giờ với suất khác. Kiểm tra lại lịch trước khi tiếp tục.", overlapSummary: "Có suất diễn trùng giờ. Bạn vẫn có thể tiếp tục sau khi kiểm tra lịch.",
  incomplete: "Chưa đủ thông tin", undated: "Chưa chọn ngày", errors: "Hoàn thiện các mục sau để tiếp tục", missing: "Thêm ít nhất một suất diễn.",
  deleteTitle: "Xóa suất diễn này?", deleteHint: "Suất diễn sẽ được xóa khỏi bản nháp. Các suất còn lại được giữ nguyên.", keep: "Giữ suất diễn", deleting: "Đang xóa suất diễn…",
  previewTitle: "Lịch diễn", previewHint: "Lịch diễn cập nhật theo nháp. Giá vé sẽ được bổ sung ở bước hạng vé.", nextPending: "Phần sơ đồ và hạng vé chưa được triển khai. Lịch diễn đã được lưu trong nháp.",
};
type SessionsCopy = { [K in keyof typeof vi]: string };
const en: SessionsCopy = {
  title: "Sessions", intro: "Add a schedule and check-in window for each session. Buyers choose one session when booking.", timezone: "Vietnam time, GMT+7", count: "sessions", session: "Session", add: "Add session", edit: "Edit session", collapse: "Collapse", duplicate: "Duplicate", remove: "Delete session", empty: "No sessions yet. Add the first session.",
  startsAt: "Starts at", endsAt: "Ends at", checkinOpensAt: "Check-in opens", checkinClosesAt: "Check-in closes", checkin: "Check-in window", suggestion: "When you select a start time, check-in is suggested 2 hours before to 30 minutes after the start. You can adjust each session.",
  required: "Select a date and time.", startInPast: "The start must be in the future.", checkinOpensLate: "Check-in cannot open after the start.", checkinClosesEarly: "Check-in must close after the start.", checkinClosesLate: "Check-in cannot close more than 24 hours after the end.", endBeforeStart: "The end must be after the start.", invalidCheckin: "Check-in must close after it opens.", overlap: "This session overlaps another session. Review the schedule before continuing.", overlapSummary: "Some sessions overlap. You can continue after reviewing the schedule.", incomplete: "Incomplete information", undated: "No date selected", errors: "Complete the following to continue", missing: "Add at least one session.",
  deleteTitle: "Delete this session?", deleteHint: "The session will be removed from this draft. Other sessions will be kept.", keep: "Keep session", deleting: "Deleting session…", previewTitle: "Schedule", previewHint: "The schedule reflects your draft. Prices will be added in the ticket classes step.", nextPending: "Seating and ticket classes are not implemented yet. Your schedule is saved in the draft.",
};

/** Session editor labels follow the interface locale rather than the event content language. */
export function useSessionsCopy(): SessionsCopy { return useLocale() === "en" ? en : vi; }
