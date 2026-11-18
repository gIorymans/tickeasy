# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: gửi 4 request "Chuẩn bị" trong 01-get-event-session-booking-context-request.md.
# Người mua phải chưa có phiên giữ chỗ trong sự kiện b01, rồi gửi request "Chuẩn bị" bên dưới.
# Nhả chỗ chạy 1 Lua script nguyên tử: chỉ phiên HELD mới hoàn tồn kho (DEL seat_lock nếu còn trỏ về
# reservationId, INCRBY inventory_ga và inventory_total, DEL reservation_active, ZREM reservation_expiry) rồi
# chuyển status RELEASED (hoặc EXPIRED nếu đã quá expiresAt). Gọi lặp chỉ đọc status, không hoàn tồn kho lần 2.
# Nếu phiên giữ chỗ của tài khoản này đang tồn tại từ file 03/04, dán reservationId vào biến reservationId.
@baseUrl = http://localhost:8080
@buyerEmail = user@tickeasy.test
@otherBuyerEmail = other-user@tickeasy.test
@password = P@ssw0rd
@buyerToken = {{loginBuyer.response.body.data.accessToken}}
@otherBuyerToken = {{loginOtherBuyer.response.body.data.accessToken}}
@reservationId = {{prepareHold.response.body.data.reservationId}}
@sessionId = 00000000-0000-4000-8000-00000000b401
@gaTicketTypeId = 00000000-0000-4000-8000-00000000b302
@missingReservationId = 00000000-0000-4000-8000-000000000b99

### Đăng nhập người mua
# @name loginBuyer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{buyerEmail}}",
  "password": "{{password}}"
}

### Đăng nhập người mua khác
# @name loginOtherBuyer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{otherBuyerEmail}}",
  "password": "{{password}}"
}

### Chuẩn bị: giữ cả hàng B (B1, B2) và 2 vé đứng
# Mong đợi 201. Ghi lại tồn kho trước khi nhả:
#   redis-cli GET inventory_ga:{{sessionId}}:{{gaTicketTypeId}}   -> X (đã trừ 2)
#   redis-cli GET inventory_total:{{sessionId}}                    -> Y (đã trừ 4)
#   redis-cli EXISTS seat_lock:{{sessionId}}:65b000000000000000000607 -> 1
# @name prepareHold
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "seatIds": ["65b000000000000000000607", "65b000000000000000000608"],
  "gaItems": [{ "ticketTypeId": "{{gaTicketTypeId}}", "quantity": 2 }]
}

### 1. Tài khoản khác không nhả được
# Mong đợi 404 BOOKING_RESERVATION_NOT_FOUND; tồn kho và seat_lock không đổi.
DELETE {{baseUrl}}/api/v1/reservations/{{reservationId}}
Authorization: Bearer {{otherBuyerToken}}

### 2. Happy case: nhả chỗ
# Mong đợi 200, message "Reservation released", data.status = RELEASED, data.remainingSeconds = 0, có data.serverTime.
# Redis sau ca này:
#   inventory_ga -> X + 2, inventory_total -> Y + 4
#   redis-cli EXISTS seat_lock:{{sessionId}}:65b000000000000000000607   -> 0 (B1, B2 trở lại AVAILABLE ở file 02)
#   redis-cli EXISTS reservation_active:00000000-0000-4000-8000-000000000b01:00000000-0000-0000-0000-0000000000b1 -> 0
#   redis-cli ZSCORE reservation_expiry {{reservationId}}               -> (nil)
#   redis-cli TTL reservation:{{reservationId}}                          -> khoảng 3600 (retention)
DELETE {{baseUrl}}/api/v1/reservations/{{reservationId}}
Authorization: Bearer {{buyerToken}}

### 3. Gọi lặp (idempotent)
# Mong đợi 200, data.status = RELEASED như ca 2; inventory_ga và inventory_total không tăng thêm.
DELETE {{baseUrl}}/api/v1/reservations/{{reservationId}}
Authorization: Bearer {{buyerToken}}

### 4. Sau khi nhả, tài khoản giữ chỗ mới được
# Mong đợi booking-context không còn activeReservation; POST ca 23 của file 03 trả 201 (không còn
# BOOKING_RESERVATION_ALREADY_ACTIVE).
GET {{baseUrl}}/api/v1/event-sessions/{{sessionId}}/booking-context
Authorization: Bearer {{buyerToken}}

### 5. Không tồn tại
# Mong đợi 404 BOOKING_RESERVATION_NOT_FOUND.
DELETE {{baseUrl}}/api/v1/reservations/{{missingReservationId}}
Authorization: Bearer {{buyerToken}}

### 6. reservationId sai định dạng
# Mong đợi 400 BOOKING_RESERVATION_ID_INVALID.
DELETE {{baseUrl}}/api/v1/reservations/123
Authorization: Bearer {{buyerToken}}

### 7. Nhả phiên đã hết hạn
# Không kiểm tra được trong 1 lần gửi với cấu hình mặc định 10 phút. Chạy Booking với RESERVATION_HOLD_TTL=30s,
# gửi lại "Chuẩn bị", đợi quá 30 giây (seat_lock đã tự hết TTL) rồi gửi: mong đợi 200, data.status = EXPIRED;
# vé đứng và inventory_total được hoàn lại (chưa có worker hết hạn ở đợt này), seat_lock của người khác
# đã giữ lại B1/B2 sau khi hết hạn không bị xóa. Gọi lặp vẫn 200 EXPIRED.
DELETE {{baseUrl}}/api/v1/reservations/{{reservationId}}
Authorization: Bearer {{buyerToken}}

### 8. Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
DELETE {{baseUrl}}/api/v1/reservations/{{reservationId}}
