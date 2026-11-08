# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-test-data.sql (README.md mục 1); biến bên dưới trỏ vào dữ liệu seed.
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@managerToken = {{loginManager.response.body.data.accessToken}}
@eventManagerToken = {{loginEventManager.response.body.data.accessToken}}
@pendingInvitationId1 = <data.id khi tạo lời mời mới ở file 04, lần thứ nhất>
@pendingInvitationId2 = <data.id khi tạo lời mời mới ở file 04, lần thứ hai>
@pendingInvitationId3 = <data.id khi tạo lời mời mới ở file 04, lần thứ ba>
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

### Một id không thu hồi được làm hỏng cả lô
# Mong đợi 409 ORG_INVITATION_ALREADY_RESPONDED; pendingInvitationId3 vẫn PENDING (không thu hồi một phần).
POST {{baseUrl}}/api/v1/organizations/current/invitations/revocations
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{ "invitationIds": ["{{pendingInvitationId3}}", "{{respondedInvitationId}}"] }

### Id không tồn tại hoặc thuộc tổ chức khác
# Mong đợi 404 ORG_INVITATION_NOT_FOUND; không lời mời nào bị thu hồi.
POST {{baseUrl}}/api/v1/organizations/current/invitations/revocations
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{ "invitationIds": ["{{pendingInvitationId3}}", "{{missingInvitationId}}"] }

### Thu hồi hàng loạt, có id lặp
# Mong đợi 200, data.revokedCount = 2, data.invitationIds không trùng.
POST {{baseUrl}}/api/v1/organizations/current/invitations/revocations
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{ "invitationIds": ["{{pendingInvitationId1}}", "{{pendingInvitationId2}}", "{{pendingInvitationId1}}"] }

### Gửi lại lô đã thu hồi
# Mong đợi 410 ORG_INVITATION_REVOKED.
POST {{baseUrl}}/api/v1/organizations/current/invitations/revocations
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{ "invitationIds": ["{{pendingInvitationId1}}"] }

### Danh sách rỗng
# Mong đợi 400 ORG_INVITATION_IDS_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/invitations/revocations
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{ "invitationIds": [] }

### Thiếu invitationIds
# Mong đợi 400 ORG_INVITATION_IDS_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/invitations/revocations
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{}

### Phần tử null
# Mong đợi 400 ORG_INVITATION_IDS_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/invitations/revocations
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{ "invitationIds": [null] }

### Phần tử sai UUID
# Mong đợi 400 ERR_REQUEST_BODY_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/invitations/revocations
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{ "invitationIds": ["not-a-uuid"] }

### Không phải ORG_MANAGER
# Mong đợi 403 ERR_FORBIDDEN.
POST {{baseUrl}}/api/v1/organizations/current/invitations/revocations
Authorization: Bearer {{eventManagerToken}}
Content-Type: application/json

{ "invitationIds": ["{{pendingInvitationId3}}"] }

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED.
# Giới hạn: quá 100 id trả 400 ORG_INVITATION_IDS_INVALID; tự sinh mảng 101 UUID để thử.
POST {{baseUrl}}/api/v1/organizations/current/invitations/revocations
Content-Type: application/json

{ "invitationIds": ["{{pendingInvitationId3}}"] }
