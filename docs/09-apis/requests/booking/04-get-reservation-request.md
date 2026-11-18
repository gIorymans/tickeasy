# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: gửi 4 request "Chuẩn bị" trong 01-get-event-session-booking-context-request.md.
# Người mua phải chưa có phiên giữ chỗ trong sự kiện b01 (release ở file 05 hoặc đặt lại Redis theo mục 4
# phần chuẩn bị file 01), rồi gửi request "Chuẩn bị" bên dưới để có reservationId.
# Reservation chỉ nằm trên Redis (reservation:{reservationId}); sau khi nhả hoặc hết hạn vẫn đọc được
# thêm 1 giờ (tickeasy.booking.reservation.retention), quá hạn đó trả 404.
@baseUrl = http://localhost:8080
@buyerEmail = user@tickeasy.test
@otherBuyerEmail = other-user@tickeasy.test
@password = P@ssw0rd
@buyerToken = {{loginBuyer.response.body.data.accessToken}}
@otherBuyerToken = {{loginOtherBuyer.response.body.data.accessToken}}
@reservationId = {{prepareHold.response.body.data.reservationId}}
@sessionId = 00000000-0000-4000-8000-00000000b401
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

### Chuẩn bị: giữ ghế A5, A6 và 1 vé đứng
# Mong đợi 201. Nếu nhận 409 BOOKING_RESERVATION_ALREADY_ACTIVE: nhả phiên cũ (file 05) rồi gửi lại;
# 409 BOOKING_SEAT_UNAVAILABLE hoặc BOOKING_TICKETS_SOLD_OUT: đặt lại Redis theo file 01.
# @name prepareHold
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "seatIds": ["65b000000000000000000605", "65b000000000000000000606"],
  "gaItems": [{ "ticketTypeId": "00000000-0000-4000-8000-00000000b302", "quantity": 1 }]
}

### 1. Happy case: phiên đang giữ
# Mong đợi 200, header Cache-Control: no-store; data.reservationId = reservationId, data.eventId = ...0b01,
# data.sessionId = sessionId, data.status = HELD, data.remainingSeconds giảm dần theo thời gian (<= 600), data.serverTime (ISO) là giờ máy chủ lúc trả lời,
# data.expiresAt không đổi giữa các lần gọi, data.totalQuantity = 3, data.seats có A5 và A6,
# data.gaItems[0] = { ticketTypeId: 00000000-0000-4000-8000-00000000b302, quantity: 1, listPrice: 500000 }.
GET {{baseUrl}}/api/v1/reservations/{{reservationId}}
Authorization: Bearer {{buyerToken}}

### 2. Reservation của tài khoản khác
# Mong đợi 404 BOOKING_RESERVATION_NOT_FOUND (không tiết lộ reservation tồn tại).
GET {{baseUrl}}/api/v1/reservations/{{reservationId}}
Authorization: Bearer {{otherBuyerToken}}

### 3. Không tồn tại
# Mong đợi 404 BOOKING_RESERVATION_NOT_FOUND.
GET {{baseUrl}}/api/v1/reservations/{{missingReservationId}}
Authorization: Bearer {{buyerToken}}

### 4. reservationId sai định dạng
# Mong đợi 400 BOOKING_RESERVATION_ID_INVALID.
GET {{baseUrl}}/api/v1/reservations/not-a-uuid
Authorization: Bearer {{buyerToken}}

### 5. Đã nhả chỗ
# Chuẩn bị: gửi DELETE ở ca 6. Mong đợi 200, data.status = RELEASED, data.remainingSeconds = 0;
# danh sách ghế và vé giữ nguyên như lúc giữ.
GET {{baseUrl}}/api/v1/reservations/{{reservationId}}
Authorization: Bearer {{buyerToken}}

### 6. Nhả chỗ để kiểm tra ca 5
# Mong đợi 200, data.status = RELEASED.
DELETE {{baseUrl}}/api/v1/reservations/{{reservationId}}
Authorization: Bearer {{buyerToken}}

### 7. Hết thời gian giữ chỗ
# Không kiểm tra được trong 1 lần gửi với cấu hình mặc định 10 phút. Chạy Booking với RESERVATION_HOLD_TTL=30s,
# gửi lại "Chuẩn bị", đợi quá 30 giây rồi gửi: mong đợi 200, data.status = EXPIRED, data.remainingSeconds = 0;
# booking-context không còn activeReservation và tài khoản giữ chỗ mới được.
GET {{baseUrl}}/api/v1/reservations/{{reservationId}}
Authorization: Bearer {{buyerToken}}

### 8. Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
GET {{baseUrl}}/api/v1/reservations/{{reservationId}}
