# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: gửi các ca 201 trong 48-post-current-organization-event-refund-requests-request.md
# rồi điền refundRequestId của yêu cầu đầu tiên.
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@organizerToken = {{loginOrganizer.response.body.data.accessToken}}
@eventId = 00000000-0000-4000-8000-000000000201
@refundRequestId = 00000000-0000-0000-0000-000000000000
@missingRefundRequestId = 00000000-0000-4000-8000-0000000009ee

### Đăng nhập: Quản lý tổ chức
# @name loginOrganizer
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "rep@tickeasy.test",
  "password": "{{password}}"
}

### Danh sách yêu cầu của sự kiện
# Mong đợi 200, PageResponse mới nhất trước; mỗi phần tử có eventName, sessions (sessionNo, startsAt,
# status), pausedSessionIds, settlement, review null khi chưa duyệt.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-requests?page=0&size=20
Authorization: Bearer {{organizerToken}}

### Lọc theo trạng thái
# Mong đợi 200, chỉ yêu cầu PENDING_APPROVAL.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-requests?status=PENDING_APPROVAL
Authorization: Bearer {{organizerToken}}

### Kích thước trang vượt giới hạn
# Mong đợi 400 ERR_PAGE_SIZE.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-requests?size=101
Authorization: Bearer {{organizerToken}}

### Chi tiết yêu cầu
# Mong đợi 200, cùng cấu trúc phần tử danh sách.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-requests/{{refundRequestId}}
Authorization: Bearer {{organizerToken}}

### Yêu cầu không tồn tại hoặc thuộc sự kiện khác
# Mong đợi 404 CATALOG_REFUND_REQUEST_NOT_FOUND.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-requests/{{missingRefundRequestId}}
Authorization: Bearer {{organizerToken}}

### Sai định dạng refundRequestId
# Mong đợi 400 CATALOG_REFUND_REQUEST_ID_INVALID.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-requests/not-a-uuid
Authorization: Bearer {{organizerToken}}
