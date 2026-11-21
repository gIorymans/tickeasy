# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-test-data.sql (ticketing) và seed-booking-orders.sql (booking), README.md mục 1.
# Cần Booking (gRPC 9093) và Catalog (gRPC GetSession, 9092) đang chạy: chủ vé lấy từ Booking,
# giờ suất diễn lấy từ Catalog theo session_id của vé.
@baseUrl = http://localhost:8080
@buyerEmail = user@tickeasy.test
@password = P@ssw0rd
@buyerToken = {{loginBuyer.response.body.data.accessToken}}
@seatedTicketId = 00000000-0000-4000-8000-000000000701
@gaTicketId = 00000000-0000-4000-8000-000000000703
@checkedInTicketId = 00000000-0000-4000-8000-000000000705
@pastTicketId = 00000000-0000-4000-8000-000000000708
@otherBuyerTicketId = 00000000-0000-4000-8000-000000000709
@unknownOrderTicketId = 00000000-0000-4000-8000-000000000710
@missingTicketId = 00000000-0000-4000-8000-000000000799

### Đăng nhập người mua sở hữu vé seed
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginBuyer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{buyerEmail}}",
  "password": "{{password}}"
}

### Vé có ghế
# Mong đợi 200, data.id = seatedTicketId, data.orderId = ...0601, data.orderItemId = ...0651,
# data.ticketClassName = VIP, data.seatLabel = A1, data.status = VALID, đủ sessionStartsAt,
# sessionEndsAt, checkinOpensAt, checkinClosesAt (lấy từ Catalog), issuedAt; data.checkedInAt = null;
# data.recipient = { name: Nguyễn Văn A, phone: 0901234567, email: user@tickeasy.test }.
# Response có thêm sessionStatus (từ Catalog GetSession) và serverTime; không có qrKey hay qrSecretHash.
# Thông tin sự kiện lấy từ cùng lần gọi Catalog GetSession: eventName {vi,en}, eventSlug, eventStatus
# (APPROVED/PUBLISHED), venueName {vi,en}, venueAddress {vi,en}, venueLocation {lat,lng}, cityName {vi,en}.
# Trường Catalog chưa có giá trị (proto bỏ trống) trả null, ví dụ en trống -> en = null; vé vẫn trả 200.
# Catalog chưa trả các field mới (bản cũ) thì các trường này đều null; sessionStartsAt... vẫn có.
# Chưa có nguồn nên không có: organizerName, gateName, entryInstructions, refundPolicy, zoneName,
# seatRow, seatNumber.
GET {{baseUrl}}/api/v1/tickets/{{seatedTicketId}}
Authorization: Bearer {{buyerToken}}

### Vé GA không có ghế và email người nhận
# Mong đợi 200, data.seatLabel = null, data.recipient.email = null.
GET {{baseUrl}}/api/v1/tickets/{{gaTicketId}}
Authorization: Bearer {{buyerToken}}

### Vé đã check-in
# Mong đợi 200, data.status = CHECKED_IN, data.checkedInAt có giá trị.
GET {{baseUrl}}/api/v1/tickets/{{checkedInTicketId}}
Authorization: Bearer {{buyerToken}}

### Vé của suất đã qua
# Mong đợi 200, data.status = VALID, data.sessionEndsAt ở quá khứ.
GET {{baseUrl}}/api/v1/tickets/{{pastTicketId}}
Authorization: Bearer {{buyerToken}}

### Vé của tài khoản khác
# Mong đợi 403 TICKET_ACCESS_DENIED.
GET {{baseUrl}}/api/v1/tickets/{{otherBuyerTicketId}}
Authorization: Bearer {{buyerToken}}

### Vé có đơn hàng mà Booking không biết
# Không chứng minh được chủ vé. Mong đợi 403 TICKET_ACCESS_DENIED.
GET {{baseUrl}}/api/v1/tickets/{{unknownOrderTicketId}}
Authorization: Bearer {{buyerToken}}

### Vé không tồn tại
# Mong đợi 404 TICKET_NOT_FOUND.
GET {{baseUrl}}/api/v1/tickets/{{missingTicketId}}
Authorization: Bearer {{buyerToken}}

### Sai định dạng UUID
# Mong đợi 400 TICKET_ID_INVALID.
GET {{baseUrl}}/api/v1/tickets/not-a-uuid
Authorization: Bearer {{buyerToken}}

### UUID thiếu ký tự
# Mong đợi 400 TICKET_ID_INVALID.
GET {{baseUrl}}/api/v1/tickets/00000000-0000-4000-8000-00000000070
Authorization: Bearer {{buyerToken}}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED.
GET {{baseUrl}}/api/v1/tickets/{{seatedTicketId}}

### Booking không phản hồi
# Không gửi được bằng request đơn lẻ: tạm dừng Booking (hoặc đặt BOOKING_GRPC_TARGET sai) rồi gửi lại
# request "Vé có ghế". Mong đợi 503 TICKET_BOOKING_UNAVAILABLE.

### Catalog không phản hồi
# Không gửi được bằng request đơn lẻ: tạm dừng Catalog (hoặc đặt CATALOG_GRPC_TARGET sai) rồi gửi lại
# request "Vé có ghế". Mong đợi 503 TICKET_CATALOG_UNAVAILABLE. Nếu Catalog chạy nhưng không có
# suất diễn của vé, mong đợi 404 TICKET_SESSION_NOT_FOUND.
