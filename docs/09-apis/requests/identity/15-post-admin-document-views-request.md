# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-admin-workspace-data.sql (README.md mục 1).
# Object key trong seed chưa có file trên MinIO: URL ký hợp lệ nhưng mở ra 404. Khi MINIO_ENABLED=false,
# URL có dạng noop://download/<key>.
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

### Xem giấy tờ hồ sơ ban tổ chức
# Mong đợi 201. data.recordType ORGANIZER_APPLICATION, recordId ...0221, expiresAt = bây giờ + 5 phút,
# documents: ID_CARD_FRONT, ID_CARD_BACK, BUSINESS_LICENSE, mỗi mục có url ký tạm.
# Sau đó gọi 14-get-admin-audit-logs với targetId ...0221: có mục DOCUMENT_VIEWED mới, actor ...0201,
# metadata.documentIds đủ ba giấy tờ. Mỗi lần gọi lại ghi thêm một mục (không idempotent, có chủ đích).
POST {{baseUrl}}/api/v1/admin/document-views
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "recordType": "ORGANIZER_APPLICATION",
  "recordId": "00000000-0000-4000-8000-000000000221"
}

### Hồ sơ cá nhân chỉ có CCCD
# Mong đợi 201, documents chỉ có ID_CARD_FRONT, ID_CARD_BACK. Hồ sơ đang do admin khác xử lý vẫn xem được.
POST {{baseUrl}}/api/v1/admin/document-views
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "recordType": "ORGANIZER_APPLICATION",
  "recordId": "00000000-0000-4000-8000-000000000222"
}

### Xem giấy tờ mới của yêu cầu thay đổi pháp lý
# Mong đợi 201, documents: ID_CARD_FRONT, SUPPORTING_DOCUMENT_1, SUPPORTING_DOCUMENT_2.
POST {{baseUrl}}/api/v1/admin/document-views
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "recordType": "ORGANIZATION_CHANGE_REQUEST",
  "recordId": "00000000-0000-4000-8000-000000000231"
}

### Yêu cầu đóng tổ chức không có giấy tờ
# Mong đợi 404, ADMIN_DOCUMENT_NOT_AVAILABLE; không ghi nhật ký.
POST {{baseUrl}}/api/v1/admin/document-views
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "recordType": "ORGANIZATION_CHANGE_REQUEST",
  "recordId": "00000000-0000-4000-8000-000000000232"
}

### Hồ sơ DRAFT chưa nộp
# Mong đợi 404, ADMIN_DOCUMENT_RECORD_NOT_FOUND.
POST {{baseUrl}}/api/v1/admin/document-views
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "recordType": "ORGANIZER_APPLICATION",
  "recordId": "00000000-0000-4000-8000-000000000223"
}

### Hồ sơ không tồn tại
# Mong đợi 404, ADMIN_DOCUMENT_RECORD_NOT_FOUND.
POST {{baseUrl}}/api/v1/admin/document-views
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "recordType": "ORGANIZER_APPLICATION",
  "recordId": "00000000-0000-4000-8000-000000000999"
}

### Sai loại hồ sơ: id là yêu cầu thay đổi nhưng gửi ORGANIZER_APPLICATION
# Mong đợi 404, ADMIN_DOCUMENT_RECORD_NOT_FOUND.
POST {{baseUrl}}/api/v1/admin/document-views
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "recordType": "ORGANIZER_APPLICATION",
  "recordId": "00000000-0000-4000-8000-000000000231"
}

### recordType không hợp lệ
# Mong đợi 400, ADMIN_DOCUMENT_RECORD_TYPE_INVALID.
POST {{baseUrl}}/api/v1/admin/document-views
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "recordType": "EVENT",
  "recordId": "00000000-0000-4000-8000-000000000221"
}

### Thiếu recordId
# Mong đợi 400, ADMIN_DOCUMENT_RECORD_ID_INVALID.
POST {{baseUrl}}/api/v1/admin/document-views
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "recordType": "ORGANIZER_APPLICATION"
}

### recordId sai định dạng UUID
# Mong đợi 400, ERR_REQUEST_BODY_INVALID.
POST {{baseUrl}}/api/v1/admin/document-views
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "recordType": "ORGANIZER_APPLICATION",
  "recordId": "khong-phai-uuid"
}

### Client không chọn được object key
# Identity bỏ qua trường lạ (không bật fail-on-unknown-properties). Mong đợi 201 như ca đầu tiên:
# URL vẫn trỏ tới key lưu trong hồ sơ ...0221, không phải "org-docs/khac/...".
POST {{baseUrl}}/api/v1/admin/document-views
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "recordType": "ORGANIZER_APPLICATION",
  "recordId": "00000000-0000-4000-8000-000000000221",
  "objectKey": "org-docs/khac/id_card_front.jpg"
}

### Tài khoản không có vai trò nền tảng
# Mong đợi 403, IDENTITY_PLATFORM_STAFF_REQUIRED; không ghi nhật ký, không trả URL.
POST {{baseUrl}}/api/v1/admin/document-views
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "recordType": "ORGANIZER_APPLICATION",
  "recordId": "00000000-0000-4000-8000-000000000221"
}
