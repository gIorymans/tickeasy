# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-organizer-applications-data.sql (README.md mục 1), cần migration V007.
# Tên trường hợp lệ: displayName, orgType, description, legalName, taxCode, address, cityCode,
# legalRepresentativeName, idCardNumber, bankCode, bankName, bankAccountNo, bankAccountHolder,
# contactEmail, contactPhone, idCardFrontKey, idCardBackKey, businessLicenseKey, logoKey.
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

### Yêu cầu bổ sung khi chưa nhận xử lý
# Mong đợi 409, ADMIN_ORG_APP_INVALID_STATE.
POST {{base}}/00000000-0000-4000-8000-000000000302/supplement-requests
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "fields": ["idCardBackKey"],
  "note": "Ảnh CCCD mặt sau bị lóa"
}

### Chuẩn bị: nhận xử lý hồ sơ ...0302
# Mong đợi 200 (hoặc 200 không đổi nếu đã nhận).
POST {{base}}/00000000-0000-4000-8000-000000000302/claim
Authorization: Bearer {{adminToken}}

### Trường không được phép bổ sung
# Mong đợi 400, ADMIN_ORG_APP_SUPPLEMENT_FIELDS_INVALID.
POST {{base}}/00000000-0000-4000-8000-000000000302/supplement-requests
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "fields": ["password"],
  "note": "Sai trường"
}

### Danh sách trường rỗng
# Mong đợi 400, ADMIN_ORG_APP_SUPPLEMENT_FIELDS_INVALID.
POST {{base}}/00000000-0000-4000-8000-000000000302/supplement-requests
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "fields": [],
  "note": "Thiếu trường"
}

### Ghi chú rỗng
# Mong đợi 400, ADMIN_ORG_APP_NOTE_INVALID.
POST {{base}}/00000000-0000-4000-8000-000000000302/supplement-requests
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "fields": ["idCardBackKey"],
  "note": "   "
}

### Yêu cầu bổ sung
# Mong đợi 201, status NEED_INFO, assignee null, lastReviewer = Admin Duyệt 1,
# supplementDeadlineAt = bây giờ + 14 ngày. Trường trùng được gộp: [idCardBackKey, bankAccountNo].
# Ghi outbox ORGANIZER_APPLICATION_SUPPLEMENT_REQUESTED và nhật ký SUPPLEMENT_REQUESTED (note, metadata.fields).
# Người nộp chỉ sửa được hai trường này qua PUT api/v1/organizer-applications/current.
POST {{base}}/00000000-0000-4000-8000-000000000302/supplement-requests
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "fields": ["idCardBackKey", "bankAccountNo", "idCardBackKey"],
  "note": "Ảnh CCCD mặt sau bị lóa, đề nghị chụp lại và kiểm tra số tài khoản"
}

### Tài khoản không có vai trò nền tảng
# Mong đợi 403, IDENTITY_PLATFORM_STAFF_REQUIRED.
POST {{base}}/00000000-0000-4000-8000-000000000303/supplement-requests
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "fields": ["idCardBackKey"],
  "note": "x"
}
