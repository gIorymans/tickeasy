# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-organization-change-requests-data.sql (README.md mục 1), cần migration V009.
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@base = {{baseUrl}}/api/v1/admin/organization-change-requests
@adminToken = {{loginAdmin.response.body.data.accessToken}}
@admin2Token = {{loginAdmin2.response.body.data.accessToken}}
@buyerToken = {{loginBuyer.response.body.data.accessToken}}

### Đăng nhập: Quản lý nền tảng 1 (oc-admin, ...0411)
# @name loginAdmin
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "oc-admin@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Quản lý nền tảng 2 (oc-admin-2, ...0412, đang xử lý yêu cầu ...0433)
# @name loginAdmin2
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "oc-admin-2@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Người mua vé
# @name loginBuyer
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "oc-buyer@tickeasy.test",
  "password": "{{password}}"
}

### Chuẩn bị: admin 1 nhận ...0434
POST {{base}}/00000000-0000-4000-8000-000000000434/claim
Authorization: Bearer {{adminToken}}

### Admin 2 trả yêu cầu admin 1 đang giữ
# Mong đợi 409, ADMIN_ORG_CHANGE_CLAIM_REQUIRED.
POST {{base}}/00000000-0000-4000-8000-000000000434/release
Authorization: Bearer {{admin2Token}}

### Trả yêu cầu về hàng đợi
# Mong đợi 200, status PENDING, assignee null, slaDueAt giữ nguyên (tính từ lúc gửi). Nhật ký có RELEASED.
POST {{base}}/00000000-0000-4000-8000-000000000434/release
Authorization: Bearer {{adminToken}}

### Trả lại lần nữa khi đã về hàng đợi
# Mong đợi 409, ADMIN_ORG_CHANGE_INVALID_STATE.
POST {{base}}/00000000-0000-4000-8000-000000000434/release
Authorization: Bearer {{adminToken}}

### Tài khoản không có vai trò nền tảng
# Mong đợi 403, IDENTITY_PLATFORM_STAFF_REQUIRED.
POST {{base}}/00000000-0000-4000-8000-000000000433/release
Authorization: Bearer {{buyerToken}}
