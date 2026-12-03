import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";

export function describeAdminDebtError(error: unknown, fallback: string): string {
  if (!isApiError(error)) {
    return error instanceof Error && error.message ? error.message : fallback;
  }
  switch (error.code) {
    case API_ERROR_CODES.debtPaymentAmountMismatch:
      return "Số tiền thanh toán phải bằng đúng số nợ còn lại.";
    case API_ERROR_CODES.debtPaymentBankRefTaken:
      return "Mã giao dịch ngân hàng này đã được sử dụng cho một khoản thanh toán khác.";
    case API_ERROR_CODES.debtPaymentPending:
      return "Công nợ đang có một khoản thanh toán chờ đối soát. Hãy xác nhận hoặc từ chối khoản đó trước.";
    case API_ERROR_CODES.debtAlreadyPaid:
      return "Công nợ này đã được tất toán trước đó.";
    case API_ERROR_CODES.debtPaymentProofInvalid:
      return "Chứng từ không hợp lệ. Chỉ chấp nhận ảnh PNG/JPEG hoặc PDF đúng dung lượng quy định.";
    case API_ERROR_CODES.debtPaymentNotPending:
      return "Khoản thanh toán này không còn ở trạng thái chờ đối soát.";
    case API_ERROR_CODES.debtPaymentNotFound:
      return "Không tìm thấy khoản thanh toán công nợ.";
    case API_ERROR_CODES.debtRejectReasonRequired:
      return "Vui lòng nhập lý do từ chối hợp lệ (tối đa 255 ký tự).";
    default:
      return error.message || fallback;
  }
}
