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

### Tất cả lời mời, trang đầu
# Mong đợi 200, data.content mới nhất trước, data.page = 0, data.size = 20, không có token lời mời.
GET {{baseUrl}}/api/v1/organizations/current/invitations
Authorization: Bearer {{managerToken}}

### Phân trang
# Mong đợi 200, data.size = 2, data.totalPages tính theo totalElements.
GET {{baseUrl}}/api/v1/organizations/current/invitations?page=0&size=2
Authorization: Bearer {{managerToken}}

### Đang chờ và còn hạn
# Mong đợi 200, mọi phần tử status = PENDING và expiresAt ở tương lai.
GET {{baseUrl}}/api/v1/organizations/current/invitations?status=PENDING
Authorization: Bearer {{managerToken}}

### Hết hạn
# Mong đợi 200, gồm cả lời mời PENDING đã quá expiresAt (hiển thị status = EXPIRED).
GET {{baseUrl}}/api/v1/organizations/current/invitations?status=EXPIRED
Authorization: Bearer {{managerToken}}

### Đã thu hồi
# Mong đợi 200, mọi phần tử status = REVOKED.
GET {{baseUrl}}/api/v1/organizations/current/invitations?status=REVOKED
Authorization: Bearer {{managerToken}}

### Trạng thái không hợp lệ
# Mong đợi 400 ERR_REQUEST_PARAMETER_TYPE_INVALID.
GET {{baseUrl}}/api/v1/organizations/current/invitations?status=UNKNOWN
Authorization: Bearer {{managerToken}}

### page âm
# Mong đợi 400 ERR_PAGE_INDEX.
GET {{baseUrl}}/api/v1/organizations/current/invitations?page=-1
Authorization: Bearer {{managerToken}}

### size vượt giới hạn
# Mong đợi 400 ERR_PAGE_SIZE.
GET {{baseUrl}}/api/v1/organizations/current/invitations?size=101
Authorization: Bearer {{managerToken}}

### Không phải ORG_MANAGER
# Mong đợi 403 ERR_FORBIDDEN.
GET {{baseUrl}}/api/v1/organizations/current/invitations
Authorization: Bearer {{eventManagerToken}}

### Không thuộc tổ chức
# Mong đợi 403 ORG_NOT_MEMBER.
GET {{baseUrl}}/api/v1/organizations/current/invitations
Authorization: Bearer {{inviteeToken}}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED.
GET {{baseUrl}}/api/v1/organizations/current/invitations
