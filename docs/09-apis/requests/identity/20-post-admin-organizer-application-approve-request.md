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

### Duyệt khi chưa nhận xử lý
# Mong đợi 409, ADMIN_ORG_APP_INVALID_STATE (...0301 đang PENDING).
POST {{base}}/00000000-0000-4000-8000-000000000301/approve
Authorization: Bearer {{adminToken}}

### Duyệt hồ sơ admin khác đang giữ
# Mong đợi 409, ADMIN_ORG_APP_CLAIM_REQUIRED.
POST {{base}}/00000000-0000-4000-8000-000000000303/approve
Authorization: Bearer {{adminToken}}

### Chuẩn bị: nhận xử lý hồ sơ ...0301
# Mong đợi 200 (hoặc 200 không đổi nếu đã nhận).
POST {{base}}/00000000-0000-4000-8000-000000000301/claim
Authorization: Bearer {{adminToken}}

### Duyệt hồ sơ
# Mong đợi 200, status APPROVED, slaDueAt null, lastReviewer = Admin Duyệt 1. Trong cùng transaction:
# - organizations ...0301: status ACTIVE, verified_by/verified_at, claim được xóa;
# - organization_memberships mới: oa-owner-business là ORG_MANAGER, is_representative = true;
# - outbox_events ORGANIZATION_APPROVED (topic account-events), relay đẩy lên Kafka (status PUBLISHED);
# - admin_audit_logs APPROVED, metadata.membershipId.
# Kiểm tra: SELECT event_type, status, payload FROM outbox_events WHERE aggregate_id = '00000000-0000-4000-8000-000000000301';
POST {{base}}/00000000-0000-4000-8000-000000000301/approve
Authorization: Bearer {{adminToken}}

### Duyệt lần hai
# Mong đợi 409, ADMIN_ORG_APP_INVALID_STATE; không tạo thêm thành viên hay sự kiện.
POST {{base}}/00000000-0000-4000-8000-000000000301/approve
Authorization: Bearer {{adminToken}}

### Chuẩn bị: nhận xử lý hồ sơ ...0304
# Mong đợi 200 (hoặc 200 không đổi nếu đã nhận).
POST {{base}}/00000000-0000-4000-8000-000000000304/claim
Authorization: Bearer {{adminToken}}

### Người nộp đã gia nhập tổ chức khác
# Mong đợi 409, ADMIN_ORG_APP_APPLICANT_IN_ORGANIZATION (oa-owner-joined là thành viên tổ chức ...0307);
# hồ sơ vẫn REVIEWING, không ghi outbox hay nhật ký.
POST {{base}}/00000000-0000-4000-8000-000000000304/approve
Authorization: Bearer {{adminToken}}

### Tài khoản không có vai trò nền tảng
# Mong đợi 403, IDENTITY_PLATFORM_STAFF_REQUIRED.
POST {{base}}/00000000-0000-4000-8000-000000000301/approve
Authorization: Bearer {{buyerToken}}
