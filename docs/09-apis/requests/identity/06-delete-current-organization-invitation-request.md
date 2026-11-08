# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-test-data.sql (README.md mục 1); biến bên dưới trỏ vào dữ liệu seed.
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@managerToken = {{loginManager.response.body.data.accessToken}}
@eventManagerToken = {{loginEventManager.response.body.data.accessToken}}
@pendingInvitationId = 00000000-0000-4000-8000-000000000101
@expiredInvitationId = 00000000-0000-4000-8000-000000000105
@respondedInvitationId = 00000000-0000-4000-8000-000000000106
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

### Không phải ORG_MANAGER
# Mong đợi 403 ERR_FORBIDDEN.
DELETE {{baseUrl}}/api/v1/organizations/current/invitations/{{pendingInvitationId}}
Authorization: Bearer {{eventManagerToken}}

### Thu hồi lời mời đang chờ
# Mong đợi 200, data.status = REVOKED, data.revokedAt có giá trị; API 08 với token cũ trả status REVOKED.
DELETE {{baseUrl}}/api/v1/organizations/current/invitations/{{pendingInvitationId}}
Authorization: Bearer {{managerToken}}

### Thu hồi lại lời mời vừa thu hồi
# Mong đợi 410 ORG_INVITATION_REVOKED.
DELETE {{baseUrl}}/api/v1/organizations/current/invitations/{{pendingInvitationId}}
Authorization: Bearer {{managerToken}}

### Thu hồi lời mời đã hết hạn
# Mong đợi 200, data.status = REVOKED.
DELETE {{baseUrl}}/api/v1/organizations/current/invitations/{{expiredInvitationId}}
Authorization: Bearer {{managerToken}}

### Thu hồi lời mời đã trả lời
# Mong đợi 409 ORG_INVITATION_ALREADY_RESPONDED.
DELETE {{baseUrl}}/api/v1/organizations/current/invitations/{{respondedInvitationId}}
Authorization: Bearer {{managerToken}}

### Không tồn tại hoặc thuộc tổ chức khác
# Mong đợi 404 ORG_INVITATION_NOT_FOUND.
DELETE {{baseUrl}}/api/v1/organizations/current/invitations/{{missingInvitationId}}
Authorization: Bearer {{managerToken}}

### Sai UUID
# Mong đợi 400 ERR_REQUEST_PARAMETER_TYPE_INVALID.
DELETE {{baseUrl}}/api/v1/organizations/current/invitations/not-a-uuid
Authorization: Bearer {{managerToken}}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED.
DELETE {{baseUrl}}/api/v1/organizations/current/invitations/{{pendingInvitationId}}
