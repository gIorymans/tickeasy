# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-organization-change-requests-data.sql (README.md mục 1), cần migration V009.
# Lý do từ danh mục: TAX_CODE_INVALID, FORGED_DOCUMENT, RISK_CRITERIA, IMPERSONATION, OTHER.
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

### Chuẩn bị: nhận ...0435
POST {{base}}/00000000-0000-4000-8000-000000000435/claim
Authorization: Bearer {{adminToken}}

### Lý do ngoài danh mục
# Mong đợi 400, ADMIN_ORG_CHANGE_REJECTION_REASON_INVALID.
POST {{base}}/00000000-0000-4000-8000-000000000435/rejections
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "reason": "NOT_IN_CATALOG",
  "note": "Không hợp lệ."
}

### Thiếu ghi chú
# Mong đợi 400, ADMIN_ORG_CHANGE_NOTE_INVALID.
POST {{base}}/00000000-0000-4000-8000-000000000435/rejections
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "reason": "FORGED_DOCUMENT"
}

### Admin 2 từ chối yêu cầu admin 1 đang giữ
# Mong đợi 409, ADMIN_ORG_CHANGE_CLAIM_REQUIRED.
POST {{base}}/00000000-0000-4000-8000-000000000435/rejections
Authorization: Bearer {{admin2Token}}
Content-Type: application/json

{
  "reason": "FORGED_DOCUMENT",
  "note": "Giấy tờ có dấu hiệu chỉnh sửa."
}

### Từ chối hợp lệ
# Mong đợi 201, status REJECTED, assignee null; tổ chức ...0401 giữ nguyên tên pháp lý và địa chỉ cũ.
# outbox_events có ORGANIZATION_LEGAL_CHANGE_REJECTED (reason FORGED_DOCUMENT) gửi oc-rep@tickeasy.test;
# nhật ký có REJECTED kèm ghi chú. 24-get chi tiết trả rejectionReason và note.
POST {{base}}/00000000-0000-4000-8000-000000000435/rejections
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "reason": "FORGED_DOCUMENT",
  "note": "Giấy chứng nhận đăng ký doanh nghiệp có dấu hiệu chỉnh sửa."
}

### Từ chối lại yêu cầu đã kết thúc
# Mong đợi 409, ADMIN_ORG_CHANGE_INVALID_STATE.
POST {{base}}/00000000-0000-4000-8000-000000000435/rejections
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "reason": "OTHER",
  "note": "Lặp lại."
}

### Tài khoản không có vai trò nền tảng
# Mong đợi 403, IDENTITY_PLATFORM_STAFF_REQUIRED.
POST {{base}}/00000000-0000-4000-8000-000000000434/rejections
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "reason": "OTHER",
  "note": "Không hợp lệ."
}
