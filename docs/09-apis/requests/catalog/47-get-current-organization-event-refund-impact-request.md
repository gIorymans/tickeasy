# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị:
#   1. Identity: seed-test-data.sql (docs/09-apis/requests/identity/README.md mục 1).
#   2. Catalog (MongoDB): migration V011__organizer_refund_requests.js; một sự kiện PUBLISHED của tổ
#      chức A có ít nhất hai suất, điền eventId và hai sessionId bên dưới.
#   3. Booking có order đã thanh toán ở các suất đó; Booking (gRPC 9093) và Analytics (gRPC 9096)
#      đang chạy. FINANCE_DEFAULTS có gatewayPaymentFeeRateBp và gatewayRefundFeeRateBp.
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@organizerToken = {{loginOrganizer.response.body.data.accessToken}}
@otherOrgToken = {{loginOtherOrg.response.body.data.accessToken}}
@eventId = 00000000-0000-4000-8000-000000000201
@sessionId1 = 00000000-0000-4000-8000-000000000301
@sessionId2 = 00000000-0000-4000-8000-000000000302
@foreignSessionId = 00000000-0000-4000-8000-0000000003ee

### Đăng nhập: Quản lý tổ chức A
# @name loginOrganizer
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "rep@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: thành viên tổ chức khác
# @name loginOtherOrg
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "other-user@tickeasy.test",
  "password": "{{password}}"
}

### Ước tính hủy toàn bộ sự kiện
# Mong đợi 200. data.sessions gồm mọi suất chưa xóa theo giờ diễn; mỗi suất có orderCount,
# ticketCount, paidAmount, alreadyRefundedAmount, refundAmount = paidAmount - alreadyRefundedAmount,
# waivedPlatformFeeAmount, estimatedGatewayPaymentFeeAmount (paidAmount * gatewayPaymentFeeRateBp),
# estimatedGatewayRefundFeeAmount (refundAmount * gatewayRefundFeeRateBp, làm tròn nửa lên) và
# estimatedOrganizerDebtAmount là tổng hai phí cổng. data.totals là tổng các suất. data.settlement
# là trạng thái quyết toán từ Analytics, null nếu Analytics không phản hồi.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-impact
Authorization: Bearer {{organizerToken}}

### Ước tính hủy hai suất
# Mong đợi 200, data.sessions chỉ gồm hai suất. Suất chưa có order trả số 0.
# Suất đang thuộc yêu cầu hoàn tiền chưa kết thúc có claimedByRefundRequestId.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-impact?sessionIds={{sessionId1}}&sessionIds={{sessionId2}}
Authorization: Bearer {{organizerToken}}

### Suất lặp lại
# Mong đợi 400 CATALOG_REFUND_REQUEST_SCOPE_INVALID.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-impact?sessionIds={{sessionId1}}&sessionIds={{sessionId1}}
Authorization: Bearer {{organizerToken}}

### Suất không thuộc sự kiện
# Mong đợi 404 CATALOG_REFUND_REQUEST_SESSION_NOT_FOUND.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-impact?sessionIds={{foreignSessionId}}
Authorization: Bearer {{organizerToken}}

### Sai định dạng sessionId
# Mong đợi 400 CATALOG_SESSION_ID_INVALID.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-impact?sessionIds=abc
Authorization: Bearer {{organizerToken}}

### Sự kiện của tổ chức khác
# Mong đợi 404 CATALOG_EVENT_NOT_FOUND hoặc 403 ERR_FORBIDDEN tùy vai trò tài khoản.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-impact
Authorization: Bearer {{otherOrgToken}}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-impact

# Giới hạn: Booking dừng thì 503 CATALOG_BOOKING_UNAVAILABLE; thiếu tỷ lệ phí cổng trong
# FINANCE_DEFAULTS thì 503 CATALOG_FINANCE_CONFIG_UNAVAILABLE.
