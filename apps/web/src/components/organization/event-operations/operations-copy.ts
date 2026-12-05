"use client";

import { useLocale } from "next-intl";
import { isApiError } from "@/lib/api/api-error";
import type { RefundRequestStatus } from "@/types/refund-requests";

const vi = {
  templateStart: "Ban tổ chức thông báo hủy", templateEvent: "toàn bộ sự kiện", templateSession: "suất diễn", templateEnd: "Chúng tôi xin lỗi vì sự thay đổi này. Tickeasy sẽ hoàn 100% số tiền bạn đã thanh toán qua MoMo, trừ phần đã được hoàn trước đó. Bạn sẽ nhận thông báo khi giao dịch hoàn tiền có kết quả.",
  pause: "Tạm dừng bán", resume: "Mở bán lại", pauseTitle: "Tạm dừng bán vé sự kiện?", resumeTitle: "Mở bán lại sự kiện?",
  pauseBody: "Chặn mọi lượt giữ chỗ mới. Người đang giữ chỗ vẫn được thanh toán trong thời hạn giữ chỗ 10 phút còn lại.",
  pauseHolds: "Giữ chỗ hết hạn sẽ được trả về tồn kho nhưng chưa mở bán lại.", pauseVouchers: "Mã giảm giá gắn với sự kiện cũng tạm dừng theo.",
  resumeBody: "Người mua có thể giữ chỗ mới và thanh toán trở lại. Mã giảm giá gắn sự kiện tiếp tục áp dụng nếu còn hiệu lực và lượt dùng.",
  keepSale: "Tiếp tục bán", keepPaused: "Giữ tạm dừng", pausing: "Đang tạm dừng…", resuming: "Đang mở bán…",
  suspended: "Tổ chức đang bị tạm khóa nên chưa thể thực hiện thao tác này.",
  pausedByAdmin: "Sự kiện đang bị quản trị viên Tickeasy tạm dừng bán vé nên ban tổ chức không thể tự mở bán lại.",
  other: "Thao tác khác", cancelSession: "Hủy suất diễn", cancelEvent: "Hủy sự kiện", cancelEventTitle: "Hủy toàn bộ sự kiện?",
  cancelSessionTitle: "Hủy suất diễn", eventScope: "Áp dụng cho tất cả suất diễn của sự kiện.", sessionScope: "Chỉ vé thuộc suất này được hoàn; các suất khác tiếp tục hoạt động.",
  affected: "Vé bị ảnh hưởng", refund: "Hoàn 100% cho người mua", alreadyRefunded: "Đã hoàn trước đó", fees: "Phí cổng thanh toán ước tính (công nợ)", waivedFee: "Phí nền tảng được miễn",
  feeHint: "Phí thanh toán và phí hoàn tiền thực tế sẽ ghi nhận thành công nợ của tổ chức. Phí nền tảng được miễn.",
  refundHint: "Hoàn đủ số tiền người mua đã thanh toán qua MoMo, trừ phần đã hoàn trước đó; không phụ thuộc chính sách hoàn vé.",
  reviewHint: "Yêu cầu được gửi tới Tickeasy duyệt. Ngay khi gửi, các suất còn đang bán trong phạm vi sẽ tạm dừng bán. Suất diễn chỉ bị hủy và người mua chỉ được hoàn tiền sau khi Tickeasy duyệt.",
  irreversible: "Sau khi được duyệt, thao tác hủy không thể khôi phục.",
  reason: "Lý do hủy gửi Tickeasy", reasonHelper: "Bắt buộc, tối đa 1000 ký tự. Tickeasy dùng lý do này để duyệt yêu cầu; người mua không thấy nội dung này.", reasonError: "Nhập lý do hủy trước khi gửi yêu cầu.",
  announcement: "Nội dung thông báo gửi người mua", required: "Bắt buộc. Nội dung này được gửi tới người mua thuộc phạm vi hủy sau khi yêu cầu được duyệt.",
  announcementError: "Nhập nội dung thông báo trước khi gửi yêu cầu.",
  cancelSessionConfirm: "Gửi yêu cầu hủy suất", cancelEventConfirm: "Gửi yêu cầu hủy sự kiện", cancelling: "Đang gửi yêu cầu…", keepSession: "Giữ suất diễn", keepEvent: "Giữ sự kiện",
  impactLoading: "Đang tính số vé và số tiền hoàn…", impactError: "Chưa tải được ảnh hưởng của thao tác hủy. Thử tải lại để kiểm tra số tiền trước khi tiếp tục.", retry: "Thử lại",
  claimed: "Phạm vi này đã có yêu cầu hoàn tiền chưa kết thúc. Theo dõi yêu cầu đó trong mục Yêu cầu hoàn tiền.",
  paidOut: "Quyết toán của sự kiện đã giải ngân nên không thể gửi yêu cầu hoàn tiền từ ban tổ chức.",
  settlementUnknown: "Chưa kiểm tra được trạng thái quyết toán. Tickeasy sẽ kiểm tra lại khi bạn gửi yêu cầu.",
  settlement: "Đây là suất cuối theo lịch. Mốc quyết toán (D) tính lại theo ngày kết thúc suất cuối không bị hủy:", noSettlement: "Sau thao tác này không còn suất diễn nào. Toàn bộ sự kiện sẽ chuyển Đã hủy; không còn mốc D theo suất còn lại.",
  cancelled: "Đã hủy", completed: "Đã kết thúc", pendingRefund: "Đang có yêu cầu hoàn tiền", unavailable: "Chỉ có thể hủy sự kiện đã duyệt còn suất diễn chưa bị hủy.", noSessions: "Không còn suất diễn nào có thể hủy.", eventClaimed: "Đang có yêu cầu hoàn tiền chưa kết thúc nên chưa thể hủy toàn bộ sự kiện.",
  requests: "Yêu cầu hoàn tiền", loadingRefunds: "Đang tải yêu cầu hoàn tiền…", refundLoadError: "Chưa tải được yêu cầu hoàn tiền. Thử cập nhật lại.", refresh: "Cập nhật", refreshing: "Đang cập nhật…",
  submittedAt: "Gửi lúc", sessionsLabel: "Phạm vi", sessionNo: "Suất", requestReason: "Lý do", announcementSent: "Thông báo gửi người mua", adminNote: "Ghi chú của Tickeasy", pausedSessions: "Đã tạm dừng bán", allSessions: "Toàn bộ sự kiện", timezone: "Giờ Việt Nam, GMT+7",
  permissionError: "Quyền thao tác đã thay đổi. Kiểm tra lại vai trò và tải lại trang.", stateError: "Trạng thái sự kiện hoặc suất diễn đã thay đổi. Đóng hộp thoại và tải lại trang để kiểm tra.",
  analyticsError: "Chưa kiểm tra được trạng thái quyết toán. Dữ liệu đã nhập được giữ lại; thử gửi lại sau ít phút.",
  operationError: "Chưa thực hiện được thao tác. Dữ liệu đã nhập được giữ lại; kiểm tra kết nối rồi thử lại.",
  status: {
    PENDING_APPROVAL: "Chờ Tickeasy duyệt", APPROVED: "Đã duyệt, đang chuẩn bị hoàn tiền", REJECTED: "Bị từ chối", PROCESSING: "Đang hoàn tiền", ACTION_REQUIRED: "Cần xử lý thêm", COMPLETED: "Đã hoàn tiền",
  } satisfies Record<RefundRequestStatus, string>,
  statusHint: {
    PENDING_APPROVAL: "Bán vé các suất trong phạm vi đang tạm dừng. Người mua chưa nhận thông báo cho đến khi Tickeasy duyệt.",
    APPROVED: "Tickeasy đã duyệt. Hệ thống đang xác định các đơn cần hoàn qua MoMo.",
    REJECTED: "Bán vé vẫn đang tạm dừng. Mở bán lại bằng thao tác Mở bán lại nếu cần.",
    PROCESSING: "Các giao dịch hoàn tiền đang được xử lý qua MoMo.",
    ACTION_REQUIRED: "Một số giao dịch hoàn tiền cần Tickeasy đối soát trước khi tiếp tục.",
    COMPLETED: "Toàn bộ đơn trong phạm vi đã được hoàn tiền.",
  } satisfies Record<RefundRequestStatus, string>,
};
const en: typeof vi = {
  templateStart: "The organizer announces the cancellation of", templateEvent: "the entire event", templateSession: "the performance", templateEnd: "We apologize for this change. Tickeasy will refund 100% of the amount you paid through MoMo, less any previous refunds. You will be notified when the refund transaction has a result.",
  pause: "Pause sales", resume: "Resume sales", pauseTitle: "Pause ticket sales?", resumeTitle: "Resume ticket sales?", pauseBody: "New reservations will be blocked. Existing reservations can still be paid within their remaining 10-minute hold period.", pauseHolds: "Expired holds return to inventory but remain unavailable until sales resume.", pauseVouchers: "Discount codes attached to this event are also paused.", resumeBody: "Buyers can reserve and pay again. Event discount codes can be used if they remain valid and have uses left.", keepSale: "Continue selling", keepPaused: "Keep paused", pausing: "Pausing…", resuming: "Resuming…",
  suspended: "This action is unavailable while the organization is suspended.",
  pausedByAdmin: "This event was paused by a Tickeasy administrator and cannot be resumed by the organizer.",
  other: "Other actions", cancelSession: "Cancel performance", cancelEvent: "Cancel event", cancelEventTitle: "Cancel the entire event?", cancelSessionTitle: "Cancel performance", eventScope: "Applies to every performance of the event.", sessionScope: "Only tickets for this performance are refunded. Other performances continue.",
  affected: "Affected tickets", refund: "100% refund to buyers", alreadyRefunded: "Already refunded", fees: "Estimated payment gateway fees (debt)", waivedFee: "Waived platform fees",
  feeHint: "Actual payment and refund fees become a debt owed by the organization. Platform fees are waived.", refundHint: "Refund the full amount paid through MoMo, less any amount already refunded, regardless of the refund policy.",
  reviewHint: "The request is sent to Tickeasy for review. Performances still on sale in this scope are paused as soon as it is sent. Performances are only cancelled and buyers only refunded after Tickeasy approves.",
  irreversible: "Once approved, the cancellation cannot be undone.",
  reason: "Cancellation reason for Tickeasy", reasonHelper: "Required, up to 1000 characters. Tickeasy reviews the request with this reason; buyers do not see it.", reasonError: "Enter the cancellation reason before sending the request.",
  announcement: "Announcement to buyers", required: "Required. This message is sent to buyers within the cancellation scope once the request is approved.", announcementError: "Enter the announcement before sending the request.",
  cancelSessionConfirm: "Send performance cancellation request", cancelEventConfirm: "Send event cancellation request", cancelling: "Sending request…", keepSession: "Keep performance", keepEvent: "Keep event",
  impactLoading: "Calculating affected tickets and refund amount…", impactError: "Could not load cancellation impact. Retry to check the amount before continuing.", retry: "Retry",
  claimed: "This scope already has an unfinished refund request. Follow it under Refund requests.", paidOut: "The event settlement has a payout, so organizer refund requests are no longer accepted.", settlementUnknown: "The settlement status could not be checked. Tickeasy checks it again when you send the request.",
  settlement: "This is the last scheduled performance. The settlement date (D) is recalculated from the last remaining performance’s end:", noSettlement: "No performances will remain. The entire event becomes cancelled and there is no remaining performance for settlement date D.",
  cancelled: "Cancelled", completed: "Completed", pendingRefund: "Refund request open", unavailable: "Cancellation requires an approved event with an uncancelled performance.", noSessions: "There are no performances available to cancel.", eventClaimed: "An unfinished refund request exists, so the entire event cannot be cancelled yet.",
  requests: "Refund requests", loadingRefunds: "Loading refund requests…", refundLoadError: "Could not load refund requests. Refresh to try again.", refresh: "Refresh", refreshing: "Refreshing…",
  submittedAt: "Sent at", sessionsLabel: "Scope", sessionNo: "Performance", requestReason: "Reason", announcementSent: "Announcement to buyers", adminNote: "Note from Tickeasy", pausedSessions: "Sales paused", allSessions: "Entire event", timezone: "Vietnam time, GMT+7",
  permissionError: "Your permissions changed. Check your role and reload the page.", stateError: "The event or performance state changed. Close this dialog and reload to check it.",
  analyticsError: "The settlement status could not be checked. Your entries are preserved; try again in a few minutes.",
  operationError: "The action could not be completed. Your entries are preserved; check your connection and retry.",
  status: { PENDING_APPROVAL: "Waiting for Tickeasy", APPROVED: "Approved, preparing refunds", REJECTED: "Rejected", PROCESSING: "Refunding", ACTION_REQUIRED: "Needs attention", COMPLETED: "Refunded" },
  statusHint: {
    PENDING_APPROVAL: "Sales of the performances in scope are paused. Buyers are not notified until Tickeasy approves.",
    APPROVED: "Tickeasy approved the request. Orders to refund through MoMo are being identified.",
    REJECTED: "Sales remain paused. Use Resume sales if needed.",
    PROCESSING: "Refund transactions are being processed through MoMo.",
    ACTION_REQUIRED: "Some refund transactions need Tickeasy to reconcile them before continuing.",
    COMPLETED: "Every order in scope has been refunded.",
  },
};

export type OperationsCopy = typeof vi;

/** All operational messages follow the current workspace language. */
export function useOperationsCopy() { return useLocale() === "en" ? en : vi; }

/** Map actionable gateway errors without exposing technical exception messages. */
export function operationErrorMessage(error: unknown, t: OperationsCopy, byCode: string | null = null): string | null {
  if (!error) return null;
  if (!isApiError(error)) return t.operationError;
  if (error.code === "CATALOG_EVENT_PAUSED_BY_ADMIN_FORBIDDEN") return t.pausedByAdmin;
  if (error.status === 403 || error.status === 401) return t.permissionError;
  if (error.code === "CATALOG_ORGANIZATION_SUSPENDED") return t.suspended;
  if (error.code === "CATALOG_REFUND_REQUEST_SCOPE_CONFLICT") return t.claimed;
  if (error.code === "CATALOG_REFUND_REQUEST_SETTLEMENT_PAID_OUT") return t.paidOut;
  if (error.code === "CATALOG_ANALYTICS_UNAVAILABLE") return t.analyticsError;
  if (byCode) return byCode;
  if (error.status === 403 || error.status === 401) return t.permissionError;
  if (error.status === 409) return t.stateError;
  return t.operationError;
}
