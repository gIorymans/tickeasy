# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-organizer-applications-data.sql (README.md mục 1), cần migration V008.
# reason: TAX_CODE_INVALID, FORGED_DOCUMENT, RISK_CRITERIA, IMPERSONATION, OTHER.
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

### Từ chối hồ sơ admin khác đang giữ
# Mong đợi 409, ADMIN_ORG_APP_CLAIM_REQUIRED.
POST {{base}}/00000000-0000-4000-8000-000000000303/rejections
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "reason": "FORGED_DOCUMENT",
  "note": "Giấy phép có dấu hiệu chỉnh sửa"
}

### Lý do ngoài danh mục
# Mong đợi 400, ADMIN_ORG_APP_REJECTION_REASON_INVALID.
POST {{base}}/00000000-0000-4000-8000-000000000303/rejections
Authorization: Bearer {{admin2Token}}
Content-Type: application/json

{
  "reason": "MISSING_DOCUMENT",
  "note": "Thiếu giấy tờ"
}

### Thiếu ghi chú
# Mong đợi 400, ADMIN_ORG_APP_NOTE_INVALID.
POST {{base}}/00000000-0000-4000-8000-000000000303/rejections
Authorization: Bearer {{admin2Token}}
Content-Type: application/json

{
  "reason": "FORGED_DOCUMENT"
}

### Từ chối hồ sơ
# Mong đợi 201, status REJECTED, lastReviewer = Admin Duyệt 2; GET 17 trả rejectionReason và verificationNote.
# Ghi outbox ORGANIZER_APPLICATION_REJECTED và nhật ký REJECTED (metadata.reason).
# Người nộp được đăng ký lại; mã số thuế 0310000303 được giải phóng.
POST {{base}}/00000000-0000-4000-8000-000000000303/rejections
Authorization: Bearer {{admin2Token}}
Content-Type: application/json

{
  "reason": "FORGED_DOCUMENT",
  "note": "Giấy phép kinh doanh có dấu hiệu chỉnh sửa"
}

### Từ chối hồ sơ đã kết thúc
# Mong đợi 409, ADMIN_ORG_APP_INVALID_STATE.
POST {{base}}/00000000-0000-4000-8000-000000000303/rejections
Authorization: Bearer {{admin2Token}}
Content-Type: application/json

{
  "reason": "OTHER",
  "note": "Lần hai"
}

### Tài khoản không có vai trò nền tảng
# Mong đợi 403, IDENTITY_PLATFORM_STAFF_REQUIRED.
POST {{base}}/00000000-0000-4000-8000-000000000303/rejections
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "reason": "OTHER",
  "note": "x"
}
