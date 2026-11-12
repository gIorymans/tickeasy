# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-organizer-applications-data.sql (README.md mục 1), cần migration V007.
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@base = {{baseUrl}}/api/v1/admin/organizer-applications
@adminToken = {{loginAdmin.response.body.data.accessToken}}
@admin2Token = {{loginAdmin2.response.body.data.accessToken}}
@buyerToken = {{loginBuyer.response.body.data.accessToken}}

### Đăng nhập: Quản lý nền tảng 1 (oa-admin, ...0311)
# @name loginAdmin
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "oa-admin@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Quản lý nền tảng 2 (oa-admin-2, ...0312, đang xử lý hồ sơ ...0303)
# @name loginAdmin2
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "oa-admin-2@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Người mua vé
# @name loginBuyer
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "oa-buyer@tickeasy.test",
  "password": "{{password}}"
}

### Chuẩn bị: nhận xử lý hồ sơ ...0302
# Mong đợi 200 (hoặc 200 không đổi nếu đã nhận).
POST {{base}}/00000000-0000-4000-8000-000000000302/claim
Authorization: Bearer {{adminToken}}

### Trả hồ sơ về hàng đợi
# Mong đợi 200, status PENDING, assignee null; slaDueAt không đổi (tính từ lúc nộp). Nhật ký có RELEASED.
POST {{base}}/00000000-0000-4000-8000-000000000302/release
Authorization: Bearer {{adminToken}}

### Trả hồ sơ không ở trạng thái REVIEWING
# Mong đợi 409, ADMIN_ORG_APP_INVALID_STATE.
POST {{base}}/00000000-0000-4000-8000-000000000302/release
Authorization: Bearer {{adminToken}}

### Trả hồ sơ admin khác đang giữ
# Mong đợi 409, ADMIN_ORG_APP_CLAIM_REQUIRED (...0303 do admin 2 giữ).
POST {{base}}/00000000-0000-4000-8000-000000000303/release
Authorization: Bearer {{adminToken}}

### Tài khoản không có vai trò nền tảng
# Mong đợi 403, IDENTITY_PLATFORM_STAFF_REQUIRED.
POST {{base}}/00000000-0000-4000-8000-000000000303/release
Authorization: Bearer {{buyerToken}}
