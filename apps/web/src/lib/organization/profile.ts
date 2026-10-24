import { z } from "zod";
import { EMAIL_PATTERN, PHONE_PATTERN } from "@/lib/validation/contact-patterns";
import { DESCRIPTION_MAX_LENGTH, DISPLAY_NAME_MAX_LENGTH, NAME_MAX_LENGTH } from "@/lib/organizer/application-form";
import { ApiError } from "@/lib/api/api-error";
import type { OrgDisplayValues, OrgLegalValues } from "@/types/org-profile";

const requiredName = z.string().trim().min(1, "Nhập thông tin này.").max(NAME_MAX_LENGTH, `Tối đa ${NAME_MAX_LENGTH} ký tự.`);
const nullableContact = (pattern: RegExp, message: string) => z.string().trim().regex(pattern, message).nullable();

export const orgDisplaySchema: z.ZodType<OrgDisplayValues, OrgDisplayValues> = z.object({
  display_name: requiredName.max(DISPLAY_NAME_MAX_LENGTH, `Tối đa ${DISPLAY_NAME_MAX_LENGTH} ký tự.`),
  description: z.string().max(DESCRIPTION_MAX_LENGTH, `Tối đa ${DESCRIPTION_MAX_LENGTH} ký tự.`).nullable(),
  contact_email: nullableContact(EMAIL_PATTERN, "Nhập email hợp lệ, ví dụ lienhe@example.com."),
  contact_phone: nullableContact(PHONE_PATTERN, "Nhập số điện thoại Việt Nam hợp lệ."),
  logo_key: z.string().nullable(),
  logo_url: z.string().nullable(),
});

export const orgLegalSchema: z.ZodType<OrgLegalValues, OrgLegalValues> = z.object({
  legal_name: requiredName,
  address: requiredName.nullable(),
  legal_representative_name: requiredName,
  bank_name: requiredName,
  bank_account_number: z.string().trim().regex(/^\d{6,20}$/, "Nhập số tài khoản gồm 6 đến 20 chữ số."),
  bank_account_holder: requiredName,
}).superRefine((values, context) => {
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").replace(/\s+/g, " ").trim().toLowerCase();
  if (values.bank_account_holder && normalize(values.bank_account_holder) !== normalize(values.legal_name)) {
    context.addIssue({ code: "custom", path: ["bank_account_holder"], message: "Tên chủ tài khoản phải khớp tên pháp lý của tổ chức." });
  }
});

export const LEGAL_FIELD_LABELS: Record<keyof OrgLegalValues, string> = {
  legal_name: "Tên pháp lý", address: "Địa chỉ", legal_representative_name: "Người đại diện pháp luật",
  bank_name: "Ngân hàng", bank_account_number: "Số tài khoản", bank_account_holder: "Tên chủ tài khoản",
};

/** Translate only known domain errors; retain a clear retry path for transport failures. */
export function profileErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const messages: Record<string, string> = {
      ORG_PROFILE_FORBIDDEN: "Quyền của bạn đã thay đổi. Hãy tải lại trang để cập nhật quyền truy cập.",
      ORG_PROFILE_CONFLICT: "Dữ liệu đã thay đổi hoặc có yêu cầu đang chờ. Hãy tải lại hồ sơ trước khi thử lại.",
      ORG_PROFILE_OTP_INVALID: "Mã xác thực không đúng. Kiểm tra lại mã gồm 6 chữ số.",
      ORG_PROFILE_OTP_EXPIRED: "Mã đã hết hạn hoặc hết lượt thử. Hãy gửi lại mã.",
      ORG_PROFILE_OTP_COOLDOWN: "Chưa thể gửi lại mã. Vui lòng chờ hết thời gian đếm ngược.",
      ORG_PROFILE_INVALID: "Thông tin chưa hợp lệ. Kiểm tra biểu mẫu trước khi gửi lại.",
      ORG_PROFILE_DOCUMENT: "Không tải được giấy tờ. Đóng khung xem và thử lại.",
      ORG_PROFILE_BLOCKED: "Tổ chức còn điều kiện chưa hoàn thành. Tải lại hồ sơ để xem chi tiết.",
      ORG_PROFILE_STORAGE: "Không lưu được dữ liệu mô phỏng trong trình duyệt. Kiểm tra quyền lưu trữ rồi thử lại.",
    };
    if (messages[error.code]) return messages[error.code];
  }
  return "Không kết nối được dịch vụ hồ sơ tổ chức. Dữ liệu đã nhập vẫn được giữ; vui lòng thử lại.";
}
