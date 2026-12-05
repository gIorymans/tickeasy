"use client";

import { useLocale } from "next-intl";

const copy = {
  vi: {
    sales: "Chính sách bán", salesHint: "Bao trùm thời gian bán của mọi hạng vé",
    saleStartAt: "Thời điểm mở bán", saleEndAt: "Thời điểm kết thúc bán", timezone: "Giờ Việt Nam (GMT+7)",
    accountLimit: "Giới hạn số vé mỗi tài khoản (Không bắt buộc)", accountHint: "Đặt tối thiểu 1 vé hoặc để trống theo giới hạn mặc định của nền tảng",
    identity: "Yêu cầu CCCD người nhận vé", identityHint: "Người mua nhập CCCD của từng người nhận vé.",
    refund: "Chính sách hoàn vé", refundHint: "Chọn điều kiện khi người mua chủ động yêu cầu hoàn vé.",
    none: "Không hoàn", tiered: "Hoàn có điều kiện thời gian", noneHint: "Không hoàn tiền khi người mua chủ động hủy vé.",
    tiers: "Các mốc hoàn vé", days: "Trước giờ diễn (ngày)", rate: "Tỷ lệ hoàn (%)", add: "Thêm mốc hoàn", remove: "Xóa mốc",
    tierHint: "Từ xa đến gần giờ diễn, số ngày và tỷ lệ giảm dần.",
    noTiers: "Chưa có mốc hoàn.",
    capPrefix: "Tối đa", capSuffix: "giá vé.",
    cancellation: "Sự kiện hoặc suất diễn bị hủy: luôn hoàn 100%.",
    buyerPreview: "Người mua sẽ thấy", invalidPreview: "Hoàn tất các mốc để xem trước.",
    fees: "Phí dự kiến", feeRate: "Phí nền tảng dự kiến", feeLock: "Chốt khi sự kiện được duyệt lần đầu.",
    chooseTicket: "Hạng vé dùng để tính", noTicket: "Thêm hạng vé ở bước 3 để xem phí.",
    ticketPrice: "Giá vé", platformFee: "Phí nền tảng", gatewayFee: "Phí cổng thanh toán ước tính", net: "Doanh thu ròng ước tính",
    estimateHint: "Chưa tính giảm giá và hoàn vé. Phí cổng thanh toán tính theo thực tế.",
    formula: "Doanh thu ròng = Giá vé − Phí nền tảng − Phí cổng thanh toán.",
    loading: "Đang tải cấu hình…", configError: "Không tải được cấu hình.",
    retry: "Thử lại", errors: "Còn thiếu", reviewPending: "Bước xem lại và gửi duyệt chưa khả dụng. Các chính sách đã được lưu trong bản nháp; bạn có thể quay lại để chỉnh sửa.",
    required: "Chọn ngày và giờ.", saleOrder: "Thời điểm kết thúc bán phải sau thời điểm mở bán.", accountInteger: "Từ 1 đến {max} vé, hoặc để trống.",
    tierRequired: "Thêm ít nhất một mốc hoàn vé.", daysInteger: "Nhập số ngày lớn hơn 0.", rateRange: "Lớn hơn 0, không vượt mức trần.",
    tierOrder: "Phải nhỏ hơn mốc trước.", rateOrder: "Phải thấp hơn mốc trước.", ticketWindow: "Có giá ưu đãi theo thời gian nằm ngoài khoảng này.",
    editTickets: "Sửa thời gian bán hạng vé", tier: "Mốc", invalidPrice: "Giá hạng vé chưa hợp lệ. Quay lại bước 3 để hoàn tất giá vé.",
  },
  en: {
    sales: "Sales policy", salesHint: "Covers the sale period of every ticket class",
    saleStartAt: "Sales open", saleEndAt: "Sales close", timezone: "Vietnam time (GMT+7)",
    accountLimit: "Ticket limit per account (optional)", accountHint: "Set at least 1 ticket, or leave blank for the platform default limit",
    identity: "Require recipient citizen ID", identityHint: "Buyers enter each recipient’s citizen ID.",
    refund: "Refund policy", refundHint: "Choose conditions for buyer-requested refunds.",
    none: "No refund", tiered: "Time-based refund", noneHint: "No refund for buyer-requested cancellations.",
    tiers: "Refund deadlines", days: "Days before the session", rate: "Refund rate (%)", add: "Add refund deadline", remove: "Remove deadline",
    tierHint: "Earliest first; days and rates decrease.",
    noTiers: "No refund deadlines yet.",
    capPrefix: "Up to", capSuffix: "of the ticket price.",
    cancellation: "Cancelled event or session: always a 100% refund.",
    buyerPreview: "What buyers will see", invalidPreview: "Complete the deadlines to preview.",
    fees: "Estimated fees", feeRate: "Estimated platform fee", feeLock: "Locked at the first approval.",
    chooseTicket: "Ticket class for calculation", noTicket: "Add a ticket class in step 3 to see the fees.",
    ticketPrice: "Ticket price", platformFee: "Platform fee", gatewayFee: "Estimated payment gateway fee", net: "Estimated net revenue",
    estimateHint: "Excludes discounts and refunds. Gateway fees follow the actual charge.",
    formula: "Net revenue = Ticket price − Platform fee − Payment gateway fee.",
    loading: "Loading configuration…", configError: "Cannot load the configuration.",
    retry: "Retry", errors: "Still missing", reviewPending: "Review and submission are not available yet. Your policies are saved in the draft; you can go back to edit them.",
    required: "Choose a date and time.", saleOrder: "Sales must close after they open.", accountInteger: "1 to {max} tickets, or leave blank.",
    tierRequired: "Add at least one refund deadline.", daysInteger: "Enter days above 0.", rateRange: "Above 0, within the cap.",
    tierOrder: "Must be below the previous deadline.", rateOrder: "Must be below the previous deadline.", ticketWindow: "A time-based special price falls outside this window.",
    editTickets: "Edit ticket class sale dates", tier: "Deadline", invalidPrice: "The ticket class price is invalid. Return to step 3 to complete it.",
  },
};

/** Creator policy labels follow the active UI locale without mixing languages. */
export function usePolicyCopy() { return copy[useLocale() === "en" ? "en" : "vi"]; }
