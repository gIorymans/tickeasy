# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-test-data.sql (README.md mục 1); biến bên dưới trỏ vào dữ liệu seed.
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@managerToken = {{loginManager.response.body.data.accessToken}}
@eventManagerToken = {{loginEventManager.response.body.data.accessToken}}
@expiredInvitationId = 00000000-0000-4000-8000-000000000105
@pendingInvitationId = 00000000-0000-4000-8000-000000000101
@revokedInvitationId = 00000000-0000-4000-8000-000000000103
@respondedInvitationId = 00000000-0000-4000-8000-000000000106
@memberInvitationId = 00000000-0000-4000-8000-000000000107
@missingInvitationId = 00000000-0000-4000-8000-000000000999

### Đăng nhập: Quản lý tổ chức không phải người đại diện
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginManager
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "manager@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Nhân viên quản lý sự kiện
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginEventManager
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "event-manager@tickeasy.test",
  "password": "{{password}}"
}

### Gửi lại lời mời đã hết hạn
# Mong đợi 200, data.status = PENDING, expiresAt mới = now + 7 ngày, sendCount tăng 1.
# Outbox có ORGANIZATION_INVITATION_SENT mới; token cũ trả 404 ở API 08.
POST {{baseUrl}}/api/v1/organizations/current/invitations/{{expiredInvitationId}}/resend
Authorization: Bearer {{managerToken}}

### Gửi lại lời mời còn hạn
# Mong đợi 409 ORG_INVITATION_NOT_EXPIRED.
POST {{baseUrl}}/api/v1/organizations/current/invitations/{{pendingInvitationId}}/resend
Authorization: Bearer {{managerToken}}

### Gửi lại lời mời đã thu hồi
# Mong đợi 410 ORG_INVITATION_REVOKED.
POST {{baseUrl}}/api/v1/organizations/current/invitations/{{revokedInvitationId}}/resend
Authorization: Bearer {{managerToken}}

### Gửi lại lời mời đã trả lời
# Mong đợi 409 ORG_INVITATION_ALREADY_RESPONDED.
POST {{baseUrl}}/api/v1/organizations/current/invitations/{{respondedInvitationId}}/resend
Authorization: Bearer {{managerToken}}

### Người được mời nay đã thuộc tổ chức
# Mong đợi 409 ORG_INVITATION_ACCOUNT_IN_ORGANIZATION.
POST {{baseUrl}}/api/v1/organizations/current/invitations/{{memberInvitationId}}/resend
Authorization: Bearer {{managerToken}}

### Không phải ORG_MANAGER
# Mong đợi 403 ERR_FORBIDDEN.
POST {{baseUrl}}/api/v1/organizations/current/invitations/{{expiredInvitationId}}/resend
Authorization: Bearer {{eventManagerToken}}

### Không tồn tại hoặc thuộc tổ chức khác
# Mong đợi 404 ORG_INVITATION_NOT_FOUND.
POST {{baseUrl}}/api/v1/organizations/current/invitations/{{missingInvitationId}}/resend
Authorization: Bearer {{managerToken}}

### Sai UUID
# Mong đợi 400 ERR_REQUEST_PARAMETER_TYPE_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/invitations/not-a-uuid/resend
Authorization: Bearer {{managerToken}}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED.
POST {{baseUrl}}/api/v1/organizations/current/invitations/{{expiredInvitationId}}/resend
