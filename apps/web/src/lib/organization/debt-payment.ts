import { z } from "zod";
import { fromVenueDateTimeInput } from "@/lib/admin/venue-datetime";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import type { OrgDebtPaymentDto, OrgDebtPaymentStatus } from "@/types/org-settlements";
import type { StatusTone } from "./status-tone";

/** Proof formats and size Analytics accepts (`DebtPaymentProofStorage`, multipart limit 10MB). */
export const DEBT_PROOF_TYPES = ["image/png", "image/jpeg", "application/pdf"] as const;
export const DEBT_PROOF_MAX_BYTES = 10 * 1024 * 1024;
const BANK_REF_MAX = 100;
const NOTE_MAX = 2000;

export const DEBT_PAYMENT_STATUS: Record<OrgDebtPaymentStatus, { label: string; tone: StatusTone }> = {
  PENDING_VERIFICATION: { label: "Chờ xác minh", tone: "waiting" },
  VERIFIED: { label: "Đã xác minh", tone: "positive" },
  REJECTED: { label: "Bị từ chối", tone: "negative" },
};

/** `paidAt` is a `datetime-local` value read as Vietnam time; it cannot be in the future. */
export const debtPaymentSchema = z.object({
  bankTransRef: z.string().trim()
    .min(1, "Nhập mã giao dịch in trên chứng từ chuyển khoản.")
    .max(BANK_REF_MAX, `Mã giao dịch tối đa ${BANK_REF_MAX} ký tự.`),
  paidAt: z.string()
    .min(1, "Chọn thời điểm chuyển khoản.")
    .refine((value) => fromVenueDateTimeInput(value) !== "", "Thời điểm chuyển khoản không hợp lệ.")
    .refine((value) => {
      const iso = fromVenueDateTimeInput(value);
      return !iso || Date.parse(iso) <= Date.now();
    }, "Thời điểm chuyển khoản không được ở tương lai."),
  note: z.string().max(NOTE_MAX, `Ghi chú tối đa ${NOTE_MAX} ký tự.`),
});

export type DebtPaymentFormValues = z.infer<typeof debtPaymentSchema>;

/** A new transfer can be reported only while the debt is unpaid and no report waits for review. */
export function canReportDebtPayment(remaining: number, status: "UNPAID" | "PAID", payments: OrgDebtPaymentDto[]): boolean {
  return status === "UNPAID" && remaining > 0 && !payments.some((payment) => payment.status === "PENDING_VERIFICATION");
}

/** Explains a refused report in terms of what the organizer can do next. */
export function debtPaymentErrorMessage(error: unknown, byCode: string | null = null): string {
  if (!isApiError(error)) return "Không gửi được xác nhận chuyển khoản. Kiểm tra kết nối rồi thử lại.";
  switch (error.code) {
    case API_ERROR_CODES.debtPaymentPending:
      return "Đã có một lần báo chuyển khoản đang chờ Tickeasy xác minh. Chờ kết quả trước khi gửi lần mới.";
    case API_ERROR_CODES.debtAlreadyPaid:
      return "Công nợ này đã được thanh toán đủ. Tải lại trang để xem trạng thái mới.";
    case API_ERROR_CODES.debtPaymentAmountMismatch:
      return "Số tiền phải bằng đúng số công nợ còn lại. Tải lại trang để xem số còn lại mới nhất.";
    case API_ERROR_CODES.debtPaymentBankRefTaken:
      return "Mã giao dịch này đã được dùng cho một lần báo chuyển khoản khác. Kiểm tra lại mã trên chứng từ.";
    case API_ERROR_CODES.debtPaymentProofInvalid:
      return "Chứng từ phải là tệp PNG, JPG hoặc PDF hợp lệ, tối đa 10 MB.";
    default:
      if (byCode) return byCode;
      return error.status === 403
        ? "Bạn không còn quyền xem tài chính của tổ chức."
        : "Không gửi được xác nhận chuyển khoản. Vui lòng thử lại.";
  }
}
