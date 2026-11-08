# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-test-data.sql (README.md mục 1); biến bên dưới trỏ vào dữ liệu seed.
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@managerToken = {{loginManager.response.body.data.accessToken}}
@eventManagerToken = {{loginEventManager.response.body.data.accessToken}}
@inviteeToken = {{loginInvitee.response.body.data.accessToken}}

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

### Đăng nhập: Người được mời (chưa thuộc tổ chức)
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginInvitee
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "invitee@tickeasy.test",
  "password": "{{password}}"
}

### Mời tài khoản đã tồn tại làm CHECKIN_STAFF
# Mong đợi 201, data.status = PENDING, data.expiresAt = now + 7 ngày, data.sendCount = 1.
# Outbox có ORGANIZATION_INVITATION_SENT kèm invitationUrl (seed-test-data.sql).
POST {{baseUrl}}/api/v1/organizations/current/invitations
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{
  "email": "invitee@tickeasy.test",
  "roleCode": "CHECKIN_STAFF"
}

### Mời email chưa có tài khoản, có chữ hoa và khoảng trắng
# Mong đợi 201, data.email đã chuẩn hóa thành new-staff@tickeasy.test.
POST {{baseUrl}}/api/v1/organizations/current/invitations
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{
  "email": "  New-Staff@Tickeasy.test ",
  "roleCode": "EVENT_MANAGER"
}

### Mời trùng email đang chờ
# Mong đợi 409 ORG_INVITATION_ALREADY_PENDING.
POST {{baseUrl}}/api/v1/organizations/current/invitations
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{
  "email": "new-staff@tickeasy.test",
  "roleCode": "CHECKIN_STAFF"
}

### Mời lại email có lời mời đã hết hạn
# Chuẩn bị: UPDATE organization_invitations SET expires_at = NOW() - INTERVAL '1 minute' WHERE email = 'new-staff@tickeasy.test' AND status = 'PENDING'.
# Mong đợi 201; lời mời cũ chuyển EXPIRED.
POST {{baseUrl}}/api/v1/organizations/current/invitations
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{
  "email": "new-staff@tickeasy.test",
  "roleCode": "CHECKIN_STAFF"
}

### Mời thành viên đã thuộc tổ chức
# Mong đợi 409 ORG_INVITATION_ACCOUNT_IN_ORGANIZATION.
POST {{baseUrl}}/api/v1/organizations/current/invitations
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{
  "email": "checker@tickeasy.test",
  "roleCode": "CHECKIN_STAFF"
}

### Mời tài khoản bị khóa
# Chuẩn bị: UPDATE accounts SET status = 'LOCKED' WHERE email = 'other-user@tickeasy.test'.
# Mong đợi 409 ORG_INVITATION_ACCOUNT_UNAVAILABLE. Khôi phục status ACTIVE sau khi thử.
POST {{baseUrl}}/api/v1/organizations/current/invitations
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{
  "email": "other-user@tickeasy.test",
  "roleCode": "CHECKIN_STAFF"
}

### Mời Quản lý nền tảng
# Chuẩn bị: email của một tài khoản có dòng trong platform_staff_roles.
# Mong đợi 409 ORG_INVITATION_PLATFORM_STAFF_FORBIDDEN.
POST {{baseUrl}}/api/v1/organizations/current/invitations
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{
  "email": "admin@tickeasy.test",
  "roleCode": "CHECKIN_STAFF"
}

### Email sai định dạng
# Mong đợi 400 ORG_INVITATION_EMAIL_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/invitations
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{
  "email": "not-an-email",
  "roleCode": "CHECKIN_STAFF"
}

### Thiếu email
# Mong đợi 400 ORG_INVITATION_EMAIL_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/invitations
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{ "roleCode": "CHECKIN_STAFF" }

### Vai trò không hợp lệ
# Mong đợi 400 ORG_ROLE_CODE_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/invitations
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{
  "email": "someone@tickeasy.test",
  "roleCode": "PLATFORM_ADMIN"
}

### Không phải ORG_MANAGER
# Mong đợi 403 ERR_FORBIDDEN.
POST {{baseUrl}}/api/v1/organizations/current/invitations
Authorization: Bearer {{eventManagerToken}}
Content-Type: application/json

{
  "email": "someone@tickeasy.test",
  "roleCode": "CHECKIN_STAFF"
}

### Không thuộc tổ chức
# Mong đợi 403 ORG_NOT_MEMBER.
POST {{baseUrl}}/api/v1/organizations/current/invitations
Authorization: Bearer {{inviteeToken}}
Content-Type: application/json

{
  "email": "someone@tickeasy.test",
  "roleCode": "CHECKIN_STAFF"
}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED.
# Giới hạn: hai request tạo cùng email đồng thời chỉ một thành công (partial unique index),
# không xác nhận được bằng request đơn lẻ.
POST {{baseUrl}}/api/v1/organizations/current/invitations
Content-Type: application/json

{
  "email": "someone@tickeasy.test",
  "roleCode": "CHECKIN_STAFF"
}
