"use client";

import { useLocale } from "next-intl";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";

const vi = {
  resend: "Gửi lại mã", resendIn: "Gửi lại mã sau", seconds: "giây", loadingRefunds: "Đang tải tiến độ hoàn tiền…",
  templateStart: "Ban tổ chức thông báo hủy", templateEvent: "toàn bộ sự kiện", templateSession: "suất diễn", templateEnd: "Chúng tôi xin lỗi vì sự thay đổi này. Tickeasy sẽ hoàn 100% số tiền bạn đã thanh toán qua MoMo, trừ phần đã được hoàn trước đó. Bạn sẽ nhận thông báo khi giao dịch hoàn tiền có kết quả.",
  pause: "Tạm dừng bán", resume: "Mở bán lại", pauseTitle: "Tạm dừng bán vé sự kiện?", resumeTitle: "Mở bán lại sự kiện?",
  pauseBody: "Chặn mọi lượt giữ chỗ mới. Người đang giữ chỗ vẫn được thanh toán trong thời hạn giữ chỗ 10 phút còn lại.",
  pauseHolds: "Giữ chỗ hết hạn sẽ được trả về tồn kho nhưng chưa mở bán lại.", pauseVouchers: "Mã giảm giá gắn với sự kiện cũng tạm dừng theo.",
  resumeBody: "Người mua có thể giữ chỗ mới và thanh toán trở lại. Mã giảm giá gắn sự kiện tiếp tục áp dụng nếu còn hiệu lực và lượt dùng.",
  keepSale: "Tiếp tục bán", keepPaused: "Giữ tạm dừng", pausing: "Đang tạm dừng…", resuming: "Đang mở bán…",
  suspended: "Tổ chức đang bị tạm khóa nên chưa thể mở bán lại.",
  other: "Thao tác khác", cancelSession: "Hủy suất diễn", cancelEvent: "Hủy sự kiện", cancelEventTitle: "Hủy toàn bộ sự kiện?",
  cancelSessionTitle: "Hủy suất diễn", eventScope: "Áp dụng cho tất cả suất diễn chưa bị hủy của sự kiện.", sessionScope: "Chỉ vé thuộc suất này được hoàn; các suất khác tiếp tục hoạt động.",
  affected: "Vé bị ảnh hưởng", refund: "Hoàn 100% cho người mua", fees: "Phí cổng thanh toán ước tính", feeHint: "Phí thanh toán và phí hoàn tiền sẽ ghi nhận thành công nợ của tổ chức. Phí nền tảng được miễn.",
  refundHint: "Hoàn đủ số tiền người mua đã thanh toán qua MoMo, trừ phần đã hoàn trước đó; không phụ thuộc chính sách hoàn vé.",
  irreversible: "Không thể khôi phục sau khi hủy.", announcement: "Nội dung thông báo gửi người mua", required: "Bắt buộc. Nội dung này được gửi tới người mua thuộc phạm vi hủy.",
  announcementError: "Nhập nội dung thông báo trước khi gửi mã xác thực.", announcementChanged: "Nếu sửa nội dung thông báo, bạn cần gửi mã xác thực mới.",
  reason: "Lý do hủy và hướng dẫn hoàn tiền", sendCode: "Gửi mã xác thực qua email", sending: "Đang gửi mã…", otp: "Mã xác thực 6 số", sentTo: "Mã đã gửi đến", otpHint: "Gửi mã và nhập đủ 6 số để xác nhận hủy. Mã có hiệu lực trong 5 phút.",
  cancelSessionConfirm: "Hủy suất diễn và hoàn tiền", cancelEventConfirm: "Hủy sự kiện và hoàn tiền", cancelling: "Đang hủy và tạo đợt hoàn tiền…", keepSession: "Giữ suất diễn", keepEvent: "Giữ sự kiện",
  impactLoading: "Đang tính số vé và số tiền hoàn…", impactError: "Chưa tải được ảnh hưởng của thao tác hủy. Thử tải lại để kiểm tra số tiền trước khi tiếp tục.", retry: "Thử lại",
  settlement: "Đây là suất cuối theo lịch. Mốc quyết toán (D) tính lại theo ngày kết thúc suất cuối không bị hủy:", noSettlement: "Sau thao tác này không còn suất diễn nào. Toàn bộ sự kiện sẽ chuyển Đã hủy; không còn mốc D theo suất còn lại.",
  cancelled: "Đã hủy", completed: "Đã kết thúc", unavailable: "Chỉ có thể hủy sự kiện đã duyệt còn suất diễn chưa bị hủy.", noSessions: "Không còn suất diễn nào có thể hủy.",
  progress: "Tiến độ hoàn tiền", preparing: "Đang chuẩn bị hoàn tiền", processing: "Đang hoàn tiền", done: "Đã hoàn tiền", failures: "Còn giao dịch hoàn tiền cần xử lý", noRefunds: "Chưa có đợt hoàn tiền để hiển thị.", preparingHint: "Hệ thống đang xác định các đơn cần hoàn. Tiền hoàn được xử lý qua MoMo; số liệu cập nhật theo kết quả giao dịch.",
  refunded: "Đã hoàn", totalRefund: "Tổng tiền cần hoàn bổ sung", orders: "đơn", failed: "Chưa hoàn thành", refresh: "Cập nhật tiến độ", refreshing: "Đang cập nhật…", refundLoadError: "Chưa tải được tiến độ hoàn tiền. Thử cập nhật lại; trạng thái hủy vẫn được giữ.", announcementSent: "Nội dung thông báo hủy", allSessions: "Toàn bộ sự kiện", timezone: "Giờ Việt Nam, GMT+7",
  invalidCode: "Mã xác thực chưa đúng. Kiểm tra email và nhập lại mã.", expiredCode: "Mã đã hết hạn. Gửi lại mã để tiếp tục.", attemptsCode: "Đã nhập sai quá số lần cho phép. Gửi lại mã mới để tiếp tục.", rateLimit: "Chưa thể gửi lại mã. Chờ 60 giây kể từ lần gửi gần nhất rồi thử lại.",
  permissionError: "Quyền thao tác đã thay đổi. Kiểm tra lại vai trò và tải lại trang.", stateError: "Trạng thái sự kiện hoặc suất diễn đã thay đổi. Đóng hộp thoại và tải lại trang để kiểm tra.", operationError: "Chưa thực hiện được thao tác. Dữ liệu đã nhập được giữ lại; kiểm tra kết nối rồi thử lại.",
};
const en: typeof vi = {
  resend: "Resend code", resendIn: "Resend code in", seconds: "seconds", loadingRefunds: "Loading refund progress…",
  templateStart: "The organizer announces the cancellation of", templateEvent: "the entire event", templateSession: "the performance", templateEnd: "We apologize for this change. Tickeasy will refund 100% of the amount you paid through MoMo, less any previous refunds. You will be notified when the refund transaction has a result.",
  pause: "Pause sales", resume: "Resume sales", pauseTitle: "Pause ticket sales?", resumeTitle: "Resume ticket sales?", pauseBody: "New reservations will be blocked. Existing reservations can still be paid within their remaining 10-minute hold period.", pauseHolds: "Expired holds return to inventory but remain unavailable until sales resume.", pauseVouchers: "Discount codes attached to this event are also paused.", resumeBody: "Buyers can reserve and pay again. Event discount codes can be used if they remain valid and have uses left.", keepSale: "Continue selling", keepPaused: "Keep paused", pausing: "Pausing…", resuming: "Resuming…", suspended: "Sales cannot resume while the organization is suspended.",
  other: "Other actions", cancelSession: "Cancel performance", cancelEvent: "Cancel event", cancelEventTitle: "Cancel the entire event?", cancelSessionTitle: "Cancel performance", eventScope: "Applies to every performance that has not already been cancelled.", sessionScope: "Only tickets for this performance are refunded. Other performances continue.", affected: "Affected tickets", refund: "100% refund to buyers", fees: "Estimated payment gateway fees", feeHint: "Payment and refund fees become a debt owed by the organization. Platform fees are waived.", refundHint: "Refund the full amount paid through MoMo, less any amount already refunded, regardless of the refund policy.", irreversible: "Cancellation cannot be undone.", announcement: "Announcement to buyers", required: "Required. This message is sent to buyers within the cancellation scope.", announcementError: "Enter the announcement before requesting a verification code.", announcementChanged: "Editing the announcement requires a new verification code.", reason: "Cancellation reason and refund instructions", sendCode: "Send verification code by email", sending: "Sending code…", otp: "6-digit verification code", sentTo: "Code sent to", otpHint: "Send a code and enter all 6 digits to confirm cancellation. Codes expire after 5 minutes.", cancelSessionConfirm: "Cancel performance and refund", cancelEventConfirm: "Cancel event and refund", cancelling: "Cancelling and preparing refunds…", keepSession: "Keep performance", keepEvent: "Keep event", impactLoading: "Calculating affected tickets and refund amount…", impactError: "Could not load cancellation impact. Retry to check the amount before continuing.", retry: "Retry", settlement: "This is the last scheduled performance. The settlement date (D) is recalculated from the last remaining performance’s end:", noSettlement: "No performances will remain. The entire event becomes cancelled and there is no remaining performance for settlement date D.", cancelled: "Cancelled", completed: "Completed", unavailable: "Cancellation requires an approved event with an uncancelled performance.", noSessions: "There are no performances available to cancel.", progress: "Refund progress", preparing: "Preparing refunds", processing: "Refunding", done: "Refunds completed", failures: "Some refunds need attention", noRefunds: "There are no refund batches to display.", preparingHint: "Eligible orders are being identified. Refunds go through MoMo; figures update from transaction results.", refunded: "Refunded", totalRefund: "Total additional refund amount", orders: "orders", failed: "Not completed", refresh: "Refresh progress", refreshing: "Refreshing…", refundLoadError: "Could not load refund progress. Refresh again; the cancellation is preserved.", announcementSent: "Cancellation announcement", allSessions: "Entire event", timezone: "Vietnam time, GMT+7", invalidCode: "The verification code is incorrect. Check your email and try again.", expiredCode: "The code expired. Request a new code to continue.", attemptsCode: "Too many incorrect attempts. Request a new code to continue.", rateLimit: "Please wait 60 seconds after the last code request before trying again.", permissionError: "Your permissions changed. Check your role and reload the page.", stateError: "The event or performance state changed. Close this dialog and reload to check it.", operationError: "The action could not be completed. Your entries are preserved; check your connection and retry.",
};

/** All operational messages follow the current workspace language. */
export function useOperationsCopy() { return useLocale() === "en" ? en : vi; }

/** Map actionable gateway errors without exposing technical exception messages. */
export function operationErrorMessage(error: unknown, t: typeof vi): string | null {
  if (!error) return null;
  if (!isApiError(error)) return t.operationError;
  if (error.code === API_ERROR_CODES.otpInvalid) return t.invalidCode;
  if (error.code === API_ERROR_CODES.otpExpired) return t.expiredCode;
  if (error.code === API_ERROR_CODES.otpAttemptsExceeded) return t.attemptsCode;
  if (error.code === "IDENTITY_OTP_RESEND_LIMIT") return t.rateLimit;
  if (error.status === 403 || error.status === 401) return t.permissionError;
  if (error.code === "CATALOG_ORGANIZATION_SUSPENDED") return t.suspended;
  if (error.status === 409) return t.stateError;
  return t.operationError;
}
