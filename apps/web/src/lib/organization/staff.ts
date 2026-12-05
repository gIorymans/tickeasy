import { z } from "zod";
import type { OrgMembership, OrgRoleCode } from "@/types/organization";
import type { OrgStaffMember } from "@/types/org-staff";

export const STAFF_ROLES: readonly OrgRoleCode[] = ["ORG_MANAGER", "EVENT_MANAGER", "CHECKIN_STAFF"];
export const inviteStaffSchema = z.object({
  email: z.email().max(254).transform((value) => value.trim().toLowerCase()),
  role_code: z.enum(["ORG_MANAGER", "EVENT_MANAGER", "CHECKIN_STAFF"]),
  event_ids: z.array(z.string()),
});

const STAFF_ERROR_MESSAGES: Record<string, string> = {
  ERR_UNAUTHORIZED: "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.",
  ERR_FORBIDDEN: "Bạn không có quyền thực hiện thao tác này.",
  ORG_NOT_MEMBER: "Tài khoản của bạn không còn thuộc tổ chức này.",
  ORG_REPRESENTATIVE_REQUIRED: "Chỉ người đại diện mới được hạ vai trò hoặc gỡ quản lý tổ chức khác.",
  ORG_ROLE_CODE_INVALID: "Vai trò không hợp lệ.",
  ORG_MEMBER_NOT_FOUND: "Thành viên không còn trong tổ chức. Danh sách đã được tải lại.",
  ORG_MEMBER_SELF_MANAGEMENT_FORBIDDEN: "Bạn không thể đổi vai trò hoặc gỡ chính mình. Hãy dùng Rời tổ chức.",
  ORG_MEMBER_REPRESENTATIVE_PROTECTED: "Không thể đổi vai trò hoặc gỡ người đại diện. Người đại diện phải chuyển tư cách trước.",
  ORG_REPRESENTATIVE_CANNOT_LEAVE: "Người đại diện phải chuyển tư cách trước khi rời tổ chức.",
  ORG_EVENT_STAFF_MEMBER_ID_INVALID: "Hãy chọn một thành viên hợp lệ để gán.",
  ORG_EVENT_STAFF_NOT_FOUND: "Thành viên chưa được gán cho sự kiện này. Danh sách đã được tải lại.",
  ORG_EVENT_STAFF_ALREADY_ASSIGNED: "Thành viên đã được gán cho sự kiện này. Danh sách đã được tải lại.",
  ORG_EVENT_STAFF_ROLE_NOT_ASSIGNABLE: "Quản lý tổ chức có quyền với mọi sự kiện nên không cần gán.",
  ORG_EVENT_STAFF_ASSIGN_FORBIDDEN: "Bạn không có quyền gán hoặc bỏ gán nhân sự cho sự kiện này.",
  ORG_INVITATION_EMAIL_INVALID: "Email không hợp lệ.",
  ORG_INVITATION_IDS_INVALID: "Hãy chọn từ 1 đến 100 lời mời.",
  ORG_INVITATION_NOT_FOUND: "Không tìm thấy lời mời. Lời mời có thể đã bị xóa hoặc thay bằng lần gửi lại.",
  ORG_INVITATION_ALREADY_PENDING: "Email này đã có lời mời đang chờ trong tổ chức.",
  ORG_INVITATION_ACCOUNT_IN_ORGANIZATION: "Tài khoản này đang thuộc một tổ chức. Họ phải rời tổ chức đó trước.",
  ORG_INVITATION_ACCOUNT_HAS_APPLICATION: "Tài khoản này đang có hồ sơ đăng ký ban tổ chức chưa xử lý xong.",
  ORG_INVITATION_ACCOUNT_UNAVAILABLE: "Tài khoản này đang bị khóa hoặc đã bị xóa.",
  ORG_INVITATION_PLATFORM_STAFF_FORBIDDEN: "Tài khoản quản lý nền tảng không thể tham gia tổ chức.",
  ORG_INVITATION_EXPIRED: "Lời mời đã hết hạn. Hãy liên hệ người mời để gửi lại.",
  ORG_INVITATION_REVOKED: "Lời mời đã bị thu hồi.",
  ORG_INVITATION_ALREADY_RESPONDED: "Lời mời đã được chấp nhận hoặc từ chối trước đó.",
  ORG_INVITATION_NOT_EXPIRED: "Chỉ gửi lại được lời mời đã hết hạn.",
  ORG_INVITATION_EMAIL_MISMATCH: "Lời mời này được gửi tới email khác. Hãy đăng nhập bằng đúng email được mời.",
  ORG_INVITATION_ORGANIZATION_UNAVAILABLE: "Tổ chức mời bạn hiện không còn nhận thành viên.",
};

/** Vietnamese message for a staff or invitation error code; unknown codes get a generic message. */
export function staffErrorMessage(code: string | null | undefined, byCode: string | null = null): string {
  return (code && STAFF_ERROR_MESSAGES[code]) || byCode || "Thao tác không thành công. Dữ liệu có thể đã thay đổi, hãy tải lại.";
}

/** Other managers may only be changed by the representative; self changes use leaving. */
export function canManageMember(actor: OrgMembership, target: OrgStaffMember): boolean {
  return actor.role === "ORG_MANAGER" && target.id !== actor.membershipId && !target.is_representative
    && (target.role_code !== "ORG_MANAGER" || actor.isRepresentative);
}

/** Event managers may assign existing check-in staff only. */
export function canAssignMember(actor: OrgMembership, target: OrgStaffMember): boolean {
  return target.role_code !== "ORG_MANAGER" && (actor.role === "ORG_MANAGER"
    || (actor.role === "EVENT_MANAGER" && target.role_code === "CHECKIN_STAFF"));
}
