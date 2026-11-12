# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-organizer-applications-data.sql (README.md mục 1), cần migration V008.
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

### Chi tiết hồ sơ doanh nghiệp
# Mong đợi 200. idCardNumberMasked ********2345, bankAccountNoMasked *********4567 (không trả số đầy đủ).
# documentTypes: ID_CARD_FRONT, ID_CARD_BACK, BUSINESS_LICENSE; mở nội dung qua 15-post-admin-document-views.
# applicant là oa-owner-business, overdue=true.
GET {{base}}/00000000-0000-4000-8000-000000000301
Authorization: Bearer {{adminToken}}

### Hồ sơ đã từ chối
# Mong đợi 200, rejectionReason TAX_CODE_INVALID, verificationNote, lastReviewer = Admin Duyệt 1.
GET {{base}}/00000000-0000-4000-8000-000000000306
Authorization: Bearer {{adminToken}}

### Hồ sơ DRAFT chưa nộp
# Mong đợi 404, ADMIN_ORG_APP_NOT_FOUND.
GET {{base}}/00000000-0000-4000-8000-000000000305
Authorization: Bearer {{adminToken}}

### Hồ sơ không tồn tại
# Mong đợi 404, ADMIN_ORG_APP_NOT_FOUND.
GET {{base}}/00000000-0000-4000-8000-000000000399
Authorization: Bearer {{adminToken}}

### applicationId sai định dạng
# Mong đợi 400, lỗi kiểu tham số.
GET {{base}}/khong-phai-uuid
Authorization: Bearer {{adminToken}}

### Tài khoản không có vai trò nền tảng
# Mong đợi 403, IDENTITY_PLATFORM_STAFF_REQUIRED.
GET {{base}}/00000000-0000-4000-8000-000000000301
Authorization: Bearer {{buyerToken}}
