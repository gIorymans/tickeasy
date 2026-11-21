# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-organization-change-requests-data.sql (README.md mục 1), cần migration V009.
# Trường được yêu cầu bổ sung: legalName, address, cityCode, businessLicenseKey, legalRepresentativeName,
# idCardNumber, idCardFrontKey, idCardBackKey, bankCode, bankName, bankAccountNo, bankAccountHolder,
# supportingDocumentKeys, reason. Mã số thuế không bao giờ được đổi.
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@base = {{baseUrl}}/api/v1/admin/organization-change-requests
@adminToken = {{loginAdmin.response.body.data.accessToken}}
@buyerToken = {{loginBuyer.response.body.data.accessToken}}

### Đăng nhập: Quản lý nền tảng 1 (oc-admin, ...0411)
# @name loginAdmin
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "oc-admin@tickeasy.test",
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

### Yêu cầu bổ sung khi chưa nhận xử lý
# Mong đợi 409, ADMIN_ORG_CHANGE_INVALID_STATE.
POST {{base}}/00000000-0000-4000-8000-000000000434/supplement-requests
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "fields": ["businessLicenseKey"],
  "note": "Giấy phép kinh doanh mới bị mờ, vui lòng tải lại bản rõ nét."
}

### Chuẩn bị: nhận ...0434
POST {{base}}/00000000-0000-4000-8000-000000000434/claim
Authorization: Bearer {{adminToken}}

### Trường không được bổ sung
# Mong đợi 400, ADMIN_ORG_CHANGE_SUPPLEMENT_FIELDS_INVALID.
POST {{base}}/00000000-0000-4000-8000-000000000434/supplement-requests
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "fields": ["taxCode"],
  "note": "Sai mã số thuế."
}

### Danh sách trường rỗng
# Mong đợi 400, ADMIN_ORG_CHANGE_SUPPLEMENT_FIELDS_INVALID.
POST {{base}}/00000000-0000-4000-8000-000000000434/supplement-requests
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "fields": [],
  "note": "Thiếu giấy tờ."
}

### Ghi chú chỉ có khoảng trắng
# Mong đợi 400, ADMIN_ORG_CHANGE_NOTE_INVALID.
POST {{base}}/00000000-0000-4000-8000-000000000434/supplement-requests
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "fields": ["businessLicenseKey"],
  "note": "   "
}

### Yêu cầu bổ sung hợp lệ
# Mong đợi 201, status NEED_INFO, assignee null, supplementDeadlineAt = bây giờ + 14 ngày, slaDueAt null.
# Trường trùng được gộp: 24-get chi tiết trả supplementFields ["businessLicenseKey", "supportingDocumentKeys"] và note.
# outbox_events có ORGANIZATION_LEGAL_CHANGE_SUPPLEMENT_REQUESTED gửi oc-rep-2@tickeasy.test;
# nhật ký có SUPPLEMENT_REQUESTED kèm ghi chú.
POST {{base}}/00000000-0000-4000-8000-000000000434/supplement-requests
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "fields": ["businessLicenseKey", " businessLicenseKey ", "supportingDocumentKeys"],
  "note": "Giấy phép kinh doanh mới bị mờ; bổ sung thêm biên bản họp đổi trụ sở."
}

### Yêu cầu bổ sung lần nữa khi đã NEED_INFO
# Mong đợi 409, ADMIN_ORG_CHANGE_INVALID_STATE.
POST {{base}}/00000000-0000-4000-8000-000000000434/supplement-requests
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "fields": ["address"],
  "note": "Bổ sung địa chỉ."
}

### Tài khoản không có vai trò nền tảng
# Mong đợi 403, IDENTITY_PLATFORM_STAFF_REQUIRED.
POST {{base}}/00000000-0000-4000-8000-000000000435/supplement-requests
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "fields": ["legalName"],
  "note": "Bổ sung."
}
