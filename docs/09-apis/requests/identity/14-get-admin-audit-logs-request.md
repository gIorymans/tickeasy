# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-admin-workspace-data.sql (README.md mục 1).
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

### Nhật ký của một hồ sơ
# Mong đợi 200, PageResponse: content[0].id ...0241, action DOCUMENT_VIEWED,
# actor = { accountId ...0202, name "Lê Kiểm Duyệt" } (không có displayName nên dùng fullName),
# metadata.documentIds = ["ID_CARD_FRONT","ID_CARD_BACK"]; totalElements 1.
GET {{baseUrl}}/api/v1/admin/audit-logs?targetType=ORGANIZER_APPLICATION&targetId=00000000-0000-4000-8000-000000000222
Authorization: Bearer {{adminToken}}

### Lọc chỉ theo targetId
# Mong đợi 200, cùng kết quả như trên.
GET {{baseUrl}}/api/v1/admin/audit-logs?targetId=00000000-0000-4000-8000-000000000222
Authorization: Bearer {{adminToken}}

### Lọc theo người thực hiện
# Mong đợi 200, chỉ các mục của ...0201 (có ...0242), actor.name "Admin Một".
GET {{baseUrl}}/api/v1/admin/audit-logs?actorAccountId=00000000-0000-4000-8000-000000000201
Authorization: Bearer {{adminToken}}

### Lọc theo khoảng thời gian, sắp mới nhất trước
# Đổi from/to cho phù hợp ngày chạy. Mong đợi 200, occurredAt thuộc [from, to), giảm dần.
GET {{baseUrl}}/api/v1/admin/audit-logs?action=DOCUMENT_VIEWED&from=2026-01-01T00:00:00Z&to=2100-01-01T00:00:00Z&page=0&size=20
Authorization: Bearer {{adminToken}}

### Phân trang
# Mong đợi 200, size 1, content có 1 phần tử, totalPages = totalElements.
GET {{baseUrl}}/api/v1/admin/audit-logs?page=0&size=1
Authorization: Bearer {{adminToken}}

### Không có kết quả
# Mong đợi 200, content rỗng, totalElements 0.
GET {{baseUrl}}/api/v1/admin/audit-logs?targetId=00000000-0000-4000-8000-000000000999
Authorization: Bearer {{adminToken}}

### from sau to
# Mong đợi 400, ADMIN_AUDIT_LOG_TIME_RANGE_INVALID.
GET {{baseUrl}}/api/v1/admin/audit-logs?from=2026-12-01T00:00:00Z&to=2026-11-01T00:00:00Z
Authorization: Bearer {{adminToken}}

### targetId quá 100 ký tự
# Mong đợi 400, ADMIN_AUDIT_LOG_TARGET_ID_INVALID.
GET {{baseUrl}}/api/v1/admin/audit-logs?targetId=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
Authorization: Bearer {{adminToken}}

### targetType không hợp lệ
# Mong đợi 400, ERR_REQUEST_PARAMETER_TYPE_INVALID.
GET {{baseUrl}}/api/v1/admin/audit-logs?targetType=EVENT
Authorization: Bearer {{adminToken}}

### Thời gian sai định dạng
# Mong đợi 400, ERR_REQUEST_PARAMETER_TYPE_INVALID.
GET {{baseUrl}}/api/v1/admin/audit-logs?from=hom-qua
Authorization: Bearer {{adminToken}}

### size vượt 100
# Mong đợi 400, ERR_PAGE_SIZE.
GET {{baseUrl}}/api/v1/admin/audit-logs?size=101
Authorization: Bearer {{adminToken}}

### page âm
# Mong đợi 400, ERR_PAGE_INDEX.
GET {{baseUrl}}/api/v1/admin/audit-logs?page=-1
Authorization: Bearer {{adminToken}}

### Tài khoản không có vai trò nền tảng
# Mong đợi 403, IDENTITY_PLATFORM_STAFF_REQUIRED.
GET {{baseUrl}}/api/v1/admin/audit-logs
Authorization: Bearer {{buyerToken}}
