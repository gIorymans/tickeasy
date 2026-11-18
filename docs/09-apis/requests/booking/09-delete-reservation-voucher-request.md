# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: phần CHUẨN BỊ DỮ LIỆU và "Chuẩn bị 1" trong 06-get-reservation-checkout-request.md.
# Người mua chưa có phiên giữ chỗ trong c01 (nhả phiên ở file 06-08 hoặc đặt lại Redis theo mục 4 file 06).
# Gỡ voucher xóa reservationId khỏi voucher_holds:{voucherId} và voucher_account_holds:{voucherId}:{accountId}
# trong cùng 1 Lua script với việc xóa voucherId khỏi hash reservation, nên lượt được trả lại ngay.
@baseUrl = http://localhost:8080
@buyerEmail = user@tickeasy.test
@otherBuyerEmail = other-user@tickeasy.test
@password = P@ssw0rd
@buyerToken = {{loginBuyer.response.body.data.accessToken}}
@otherBuyerToken = {{loginOtherBuyer.response.body.data.accessToken}}
@sessionId = 00000000-0000-4000-8000-00000000c401
@reservationId = {{prepareHold.response.body.data.reservationId}}
@otherReservationId = {{prepareOtherHold.response.body.data.reservationId}}
@missingReservationId = 00000000-0000-4000-8000-000000000c99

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

### Chuẩn bị 1: người mua giữ 3 vé đứng
# Tạm tính 1100000 (300000 + 400000 + 400000), giảm nhóm 110000, tổng 990000.
# @name prepareHold
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "gaItems": [{ "ticketTypeId": "00000000-0000-4000-8000-00000000c302", "quantity": 3 }]
}

### Chuẩn bị 2: người mua áp voucher còn 1 lượt
# Mong đợi 200, data.voucher.code = CKLAST1, data.totalAmount = 970000.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "CKLAST1"
}

### 1. Happy case: gỡ voucher, trả lượt đã giữ
# Mong đợi 200, message "Voucher removed", data.voucher = null, data.voucherDiscountAmount = 0, data.totalAmount = 990000.
#   redis-cli ZCARD voucher_holds:00000000-0000-4000-8000-000000000d10                                        -> 0
#   redis-cli ZCARD voucher_account_holds:00000000-0000-4000-8000-000000000d10:00000000-0000-0000-0000-0000000000b1 -> 0
#   redis-cli HEXISTS reservation:{{reservationId}} voucherId                                                   -> 0
DELETE {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}

### 2. Gỡ lần nữa (idempotent)
# Mong đợi 200, response như ca 1; không đổi gì trên Redis.
DELETE {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}

### Chuẩn bị 3: người mua khác giữ 1 vé ban công
# @name prepareOtherHold
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "gaItems": [{ "ticketTypeId": "00000000-0000-4000-8000-00000000c303", "quantity": 1 }]
}

### 3. Lượt vừa trả được tài khoản khác dùng
# Mong đợi 200, data.voucher.code = CKLAST1, discountAmount = 20000 (trước ca 1 sẽ là 409 BOOKING_VOUCHER_EXHAUSTED).
PUT {{baseUrl}}/api/v1/reservations/{{otherReservationId}}/voucher
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json

{
  "code": "CKLAST1"
}

### 4. Nhả phiên cũng trả lượt voucher
# DELETE reservation (file 05) trả lượt cùng lúc với nhả vé. Mong đợi 200, data.status = RELEASED;
#   redis-cli ZCARD voucher_holds:00000000-0000-4000-8000-000000000d10 -> 0
DELETE {{baseUrl}}/api/v1/reservations/{{otherReservationId}}
Authorization: Bearer {{otherBuyerToken}}

### 5. Gỡ voucher trên phiên đã nhả
# Mong đợi 409 BOOKING_RESERVATION_RELEASED.
DELETE {{baseUrl}}/api/v1/reservations/{{otherReservationId}}/voucher
Authorization: Bearer {{otherBuyerToken}}

### 6. Reservation của tài khoản khác
# Mong đợi 404 BOOKING_RESERVATION_NOT_FOUND.
DELETE {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{otherBuyerToken}}

### 7. Không tồn tại
# Mong đợi 404 BOOKING_RESERVATION_NOT_FOUND.
DELETE {{baseUrl}}/api/v1/reservations/{{missingReservationId}}/voucher
Authorization: Bearer {{buyerToken}}

### 8. reservationId sai định dạng
# Mong đợi 400 BOOKING_RESERVATION_ID_INVALID.
DELETE {{baseUrl}}/api/v1/reservations/not-a-uuid/voucher
Authorization: Bearer {{buyerToken}}

### 9. Phiên đã hết hạn
# Không kiểm tra được trong 1 lần gửi với cấu hình mặc định 10 phút. Chạy Booking với RESERVATION_HOLD_TTL=30s,
# gửi lại Chuẩn bị 1 và 2, đợi quá 30 giây rồi gửi: mong đợi 409 BOOKING_RESERVATION_EXPIRED. Lượt giữ đã tự hết
# tác dụng khi phiên hết hạn (score <= thời điểm hiện tại), lần áp voucher kế tiếp dọn khỏi sorted set.
DELETE {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}

### 10. Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
DELETE {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
