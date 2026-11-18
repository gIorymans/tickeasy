# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-test-data.sql (ticketing) và seed-booking-orders.sql (booking), README.md mục 1.
# Cần Booking (gRPC 9093) và Catalog (gRPC GetSession, 9092) đang chạy: chủ vé lấy từ Booking,
# giờ suất diễn lấy từ Catalog theo session_id của vé.
# Giờ suất diễn lấy từ Catalog: các mốc ghi trong README.md mục 1 phải khớp suất diễn trên Catalog.
# Catalog chỉ được gọi với vé VALID; vé CHECKED_IN, VOIDED, CANCELLATION_PENDING trả ngay không cần Catalog.
# Định dạng qrKey: chuỗi Base64 chuẩn (có padding '=') của HMAC-SHA256(secretKey, ticketId + sessionId)
# (32 byte, 44 ký tự), chính là tickets.qr_secret_hash. Client dùng nguyên chuỗi này (byte UTF-8 của chuỗi,
# không giải mã Base64) làm khóa HMAC-SHA256(qrKey, ticketId + step), cùng cách Scanner/Ticketing kiểm tra.
# dynamic-qr-flow.md chưa nêu mã hóa khóa và chữ ký, cần chốt lại trong tài liệu.
# data.qrKey là dữ liệu nhạy cảm: không dán response chứa khóa vào issue, chat hay log.
@baseUrl = http://localhost:8080
@buyerEmail = user@tickeasy.test
@password = P@ssw0rd
@buyerToken = {{loginBuyer.response.body.data.accessToken}}
@activeTicketId = 00000000-0000-4000-8000-000000000701
@lockedTicketId = 00000000-0000-4000-8000-000000000703
@windowEdgeTicketId = 00000000-0000-4000-8000-000000000704
@usedTicketId = 00000000-0000-4000-8000-000000000705
@voidedTicketId = 00000000-0000-4000-8000-000000000706
@cancellingTicketId = 00000000-0000-4000-8000-000000000707
@expiredTicketId = 00000000-0000-4000-8000-000000000708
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

### Vé hợp lệ trong khung hiển thị
# Mong đợi 200, header Cache-Control: no-store; data.qrState = ACTIVE, data.qrKey có giá trị,
# data.stepSeconds = 30, data.validUntil = checkinClosesAt của vé, data.serverTime; không có
# availableAt và checkedInAt. Client sinh QR {ticketId}.{step}.{HMAC-SHA256(qrKey, ticketId + step)}
# với step = floor(serverTime / 30 giây).
GET {{baseUrl}}/api/v1/tickets/{{activeTicketId}}/qr-credential
Authorization: Bearer {{buyerToken}}

### Gọi lặp cùng vé
# Đồng bộ định kỳ 60 giây (dynamic-qr-flow.md 1.2). Mong đợi 200, data.qrKey giống lần trước,
# data.serverTime mới hơn.
GET {{baseUrl}}/api/v1/tickets/{{activeTicketId}}/qr-credential
Authorization: Bearer {{buyerToken}}

### Biên vừa vào khung 24 giờ trước giờ diễn
# Suất bắt đầu sau 23 giờ 50 phút. Mong đợi 200, data.qrState = ACTIVE. Nếu đã chạy seed quá 10
# phút trước vẫn ACTIVE; ca ngay trước biên được phủ bởi vé LOCKED bên dưới.
GET {{baseUrl}}/api/v1/tickets/{{windowEdgeTicketId}}/qr-credential
Authorization: Bearer {{buyerToken}}

### Chưa tới khung hiển thị
# Suất bắt đầu sau 5 ngày. Mong đợi 200, data.qrState = LOCKED, data.availableAt = sessionStartsAt
# trừ 24 giờ, data.serverTime; không có qrKey.
GET {{baseUrl}}/api/v1/tickets/{{lockedTicketId}}/qr-credential
Authorization: Bearer {{buyerToken}}

### Vé đã check-in
# Mong đợi 200, data.qrState = USED, data.checkedInAt, data.serverTime; không có qrKey.
GET {{baseUrl}}/api/v1/tickets/{{usedTicketId}}/qr-credential
Authorization: Bearer {{buyerToken}}

### Vé đã hủy
# Mong đợi 200, data.qrState = VOIDED, data.serverTime; không có qrKey.
GET {{baseUrl}}/api/v1/tickets/{{voidedTicketId}}/qr-credential
Authorization: Bearer {{buyerToken}}

### Vé đang chờ hủy trong khung hiển thị
# Vé CANCELLATION_PENDING không được check-in. Mong đợi 200, data.qrState = VOIDED; không có qrKey.
GET {{baseUrl}}/api/v1/tickets/{{cancellingTicketId}}/qr-credential
Authorization: Bearer {{buyerToken}}

### Đã qua giờ đóng soát vé
# Mong đợi 200, data.qrState = EXPIRED, data.serverTime; không có qrKey.
GET {{baseUrl}}/api/v1/tickets/{{expiredTicketId}}/qr-credential
Authorization: Bearer {{buyerToken}}

### Vé của tài khoản khác
# Vé đang ACTIVE với chủ của nó. Mong đợi 403 TICKET_ACCESS_DENIED, không lộ qrKey.
GET {{baseUrl}}/api/v1/tickets/{{otherBuyerTicketId}}/qr-credential
Authorization: Bearer {{buyerToken}}

### Vé có đơn hàng mà Booking không biết
# Không chứng minh được chủ vé. Mong đợi 403 TICKET_ACCESS_DENIED, không lộ qrKey.
GET {{baseUrl}}/api/v1/tickets/{{unknownOrderTicketId}}/qr-credential
Authorization: Bearer {{buyerToken}}

### Vé không tồn tại
# Mong đợi 404 TICKET_NOT_FOUND.
GET {{baseUrl}}/api/v1/tickets/{{missingTicketId}}/qr-credential
Authorization: Bearer {{buyerToken}}

### Sai định dạng UUID
# Mong đợi 400 TICKET_ID_INVALID.
GET {{baseUrl}}/api/v1/tickets/not-a-uuid/qr-credential
Authorization: Bearer {{buyerToken}}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED.
GET {{baseUrl}}/api/v1/tickets/{{activeTicketId}}/qr-credential

### Booking không phản hồi
# Không gửi được bằng request đơn lẻ: tạm dừng Booking (hoặc đặt BOOKING_GRPC_TARGET sai) rồi gửi lại
# request "Vé hợp lệ trong khung hiển thị". Mong đợi 503 TICKET_BOOKING_UNAVAILABLE.

### Catalog không phản hồi
# Không gửi được bằng request đơn lẻ: tạm dừng Catalog (hoặc đặt CATALOG_GRPC_TARGET sai) rồi gửi lại
# request "Vé hợp lệ trong khung hiển thị" (vé VALID). Mong đợi 503 TICKET_CATALOG_UNAVAILABLE. Nếu Catalog chạy nhưng không có
# suất diễn của vé, mong đợi 404 TICKET_SESSION_NOT_FOUND.
