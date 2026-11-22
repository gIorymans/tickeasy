# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: gửi các ca 201 trong 48-post-current-organization-event-refund-requests-request.md,
# điền refundRequestId của yêu cầu SESSION_CANCELLED và ORGANIZER_COMPENSATION bên dưới.
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@adminToken = {{loginAdmin.response.body.data.accessToken}}
@organizerToken = {{loginOrganizer.response.body.data.accessToken}}
@eventId = 00000000-0000-4000-8000-000000000201
@cancelRequestId = 00000000-0000-0000-0000-000000000000
@compensationRequestId = 00000000-0000-0000-0000-000000000000
@missingRefundRequestId = 00000000-0000-4000-8000-0000000009ee

### Đăng nhập: Quản lý nền tảng
# @name loginAdmin
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "admin@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Quản lý tổ chức
# @name loginOrganizer
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "rep@tickeasy.test",
  "password": "{{password}}"
}

### Hàng đợi chờ duyệt
# Mong đợi 200, chỉ PENDING_APPROVAL, cũ nhất trước.
GET {{baseUrl}}/api/v1/admin/refund-requests?page=0&size=20
Authorization: Bearer {{adminToken}}

### Lọc theo sự kiện và trạng thái
# Mong đợi 200.
GET {{baseUrl}}/api/v1/admin/refund-requests?status=REJECTED&eventId={{eventId}}
Authorization: Bearer {{adminToken}}

### Chi tiết
# Mong đợi 200.
GET {{baseUrl}}/api/v1/admin/refund-requests/{{cancelRequestId}}
Authorization: Bearer {{adminToken}}

### Chi tiết không tồn tại
# Mong đợi 404 CATALOG_REFUND_REQUEST_NOT_FOUND.
GET {{baseUrl}}/api/v1/admin/refund-requests/{{missingRefundRequestId}}
Authorization: Bearer {{adminToken}}

### Duyệt yêu cầu hủy suất
# Mong đợi 200, data.status APPROVED, data.review.decision APPROVED, data.feeConfigVersion lấy từ
# FINANCE_DEFAULTS. Suất SCHEDULED trong phạm vi chuyển CANCELLED. catalog_outbox_messages có
# ORGANIZER_REFUND_APPROVED (refundRequestId, orgId, catalogEventId, sessionIds, reasonType,
# announcementText, approvedBy, approvedAt, feeConfigVersion, currency) trên refund-request-events.
# refund_request_sessions vẫn giữ suất đến khi yêu cầu COMPLETED.
POST {{baseUrl}}/api/v1/admin/refund-requests/{{cancelRequestId}}/approve
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "note": "Đã xác minh thông báo hủy của ban tổ chức"
}

### Duyệt lặp lại
# Mong đợi 409 CATALOG_REFUND_REQUEST_STATUS_INVALID, không ghi thêm outbox.
POST {{baseUrl}}/api/v1/admin/refund-requests/{{cancelRequestId}}/approve
Authorization: Bearer {{adminToken}}

### Từ chối yêu cầu đã duyệt
# Mong đợi 409 CATALOG_REFUND_REQUEST_STATUS_INVALID.
POST {{baseUrl}}/api/v1/admin/refund-requests/{{cancelRequestId}}/rejections
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "reason": "Không hợp lệ"
}

### Từ chối thiếu lý do
# Mong đợi 400 CATALOG_REFUND_REQUEST_REJECTION_REASON_REQUIRED.
POST {{baseUrl}}/api/v1/admin/refund-requests/{{compensationRequestId}}/rejections
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "reason": ""
}

### Từ chối yêu cầu bồi thường
# Mong đợi 200, data.status REJECTED, data.review.note là lý do. refund_request_sessions không còn
# suất của yêu cầu; suất vẫn isSalePaused true (BTC tự mở bán lại). Outbox có
# ORGANIZER_REFUND_REJECTED để Analytics release hold theo refundRequestId.
POST {{baseUrl}}/api/v1/admin/refund-requests/{{compensationRequestId}}/rejections
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "reason": "Chưa đủ căn cứ về sự cố âm thanh, vui lòng bổ sung biên bản"
}

### Quản lý tổ chức gọi API admin
# Mong đợi 403 ERR_FORBIDDEN.
GET {{baseUrl}}/api/v1/admin/refund-requests
Authorization: Bearer {{organizerToken}}

### Sai định dạng refundRequestId
# Mong đợi 400 CATALOG_REFUND_REQUEST_ID_INVALID.
POST {{baseUrl}}/api/v1/admin/refund-requests/abc/approve
Authorization: Bearer {{adminToken}}

# Giới hạn: hai admin duyệt và từ chối cùng lúc: một lệnh 200, lệnh còn lại 409
# CATALOG_REFUND_REQUEST_STATUS_INVALID (findAndModify có điều kiện status PENDING_APPROVAL).
