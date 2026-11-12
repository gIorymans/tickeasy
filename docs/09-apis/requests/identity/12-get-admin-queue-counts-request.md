# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-admin-workspace-data.sql (README.md mục 1).
# Số đếm tính trên toàn bộ database; nếu database chỉ có dữ liệu seed thì kết quả đúng như mô tả.
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@adminToken = {{loginAdmin.response.body.data.accessToken}}
@buyerToken = {{loginBuyer.response.body.data.accessToken}}

### Đăng nhập: Quản lý nền tảng
# @name loginAdmin
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "platform-admin@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Người mua vé
# @name loginBuyer
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "ws-buyer@tickeasy.test",
  "password": "{{password}}"
}

### Số việc trong các hàng đợi
# Mong đợi 200, slaBusinessDays = 2.
# organizerApplications: pending 2 (PENDING ...0221 + REVIEWING ...0222), unclaimed 1 (...0221),
#   overdue 1 (...0221 nộp 6 ngày trước). Hồ sơ DRAFT ...0223 và APPROVED ...0224 không được đếm.
# organizationChangeRequests: pending 2, unclaimed 2, overdue 1 (...0231 tạo 5 ngày trước).
GET {{baseUrl}}/api/v1/admin/queue-counts
Authorization: Bearer {{adminToken}}

### Biên SLA: hồ sơ vừa nộp không quá hạn
# Chuẩn bị: UPDATE organizations SET submitted_at = NOW() WHERE id = '00000000-0000-4000-8000-000000000221';
# Mong đợi organizerApplications.overdue = 0, pending vẫn 2. Chạy lại seed sau đó.
GET {{baseUrl}}/api/v1/admin/queue-counts
Authorization: Bearer {{adminToken}}

### Tài khoản không có vai trò nền tảng
# Mong đợi 403, IDENTITY_PLATFORM_STAFF_REQUIRED.
GET {{baseUrl}}/api/v1/admin/queue-counts
Authorization: Bearer {{buyerToken}}

### Thiếu token
# Mong đợi 401.
GET {{baseUrl}}/api/v1/admin/queue-counts
