# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-admin-workspace-data.sql (README.md mục 1).
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@adminToken = {{loginAdmin.response.body.data.accessToken}}
@buyerToken = {{loginBuyer.response.body.data.accessToken}}

### Đăng nhập: Quản lý nền tảng
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginAdmin
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "platform-admin@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Người mua vé không có vai trò nền tảng
# Mong đợi 200, data.accessToken.
# @name loginBuyer
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "ws-buyer@tickeasy.test",
  "password": "{{password}}"
}

### Thông tin Quản lý nền tảng
# Mong đợi 200. data.accountId = ...0201, email platform-admin@tickeasy.test, displayName "Admin Một",
# fullName "Trần Quản Trị", roles[0].code = PLATFORM_ADMIN kèm name, assignedAt (ISO 8601 UTC),
# permissions = ["SYSTEM_ADMIN"].
GET {{baseUrl}}/api/v1/platform-staff/me
Authorization: Bearer {{adminToken}}

### Tài khoản không có vai trò nền tảng
# Mong đợi 403, error.code = IDENTITY_PLATFORM_STAFF_REQUIRED.
GET {{baseUrl}}/api/v1/platform-staff/me
Authorization: Bearer {{buyerToken}}

### Thiếu token
# Mong đợi 401, Gateway chặn trước khi tới Identity.
GET {{baseUrl}}/api/v1/platform-staff/me

### Token hợp lệ nhưng vai trò nền tảng đã bị thu hồi
# Token còn hạn vẫn mang PLATFORM_ADMIN; Identity kiểm tra lại trong database.
# Chuẩn bị: đăng nhập loginAdmin, rồi chạy trên database identity:
#   DELETE FROM platform_staff_roles WHERE account_id = '00000000-0000-4000-8000-000000000201';
# Mong đợi 403, IDENTITY_PLATFORM_STAFF_REQUIRED. Chạy lại seed để khôi phục.
GET {{baseUrl}}/api/v1/platform-staff/me
Authorization: Bearer {{adminToken}}

### Tài khoản bị khóa sau khi đăng nhập
# Chuẩn bị: đăng nhập loginAdmin, rồi chạy:
#   UPDATE accounts SET status = 'LOCKED' WHERE id = '00000000-0000-4000-8000-000000000201';
# Mong đợi 403, IDENTITY_PLATFORM_STAFF_REQUIRED (hoặc 401 nếu Gateway đã thu hồi phiên). Chạy lại seed.
GET {{baseUrl}}/api/v1/platform-staff/me
Authorization: Bearer {{adminToken}}
