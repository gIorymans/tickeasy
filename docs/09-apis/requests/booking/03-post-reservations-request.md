# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: gửi 4 request "Chuẩn bị" trong 01-get-event-session-booking-context-request.md, tồn kho
# vừa đặt lại (mục 4 của phần chuẩn bị file 01). Gửi các ca theo thứ tự: ca 1-22 cần người mua chưa có
# phiên giữ chỗ trong sự kiện b01 (mỗi tài khoản chỉ có 1 phiên giữ chỗ cho mỗi sự kiện).
# Giữ chỗ chạy 1 Lua script nguyên tử trên Redis: kiểm tra phiên đang giữ, khóa ghế
# (SET seat_lock:{sessionId}:{seatId} reservationId EX 600), trừ inventory_ga và inventory_total, ghi
# reservation:{reservationId}, reservation_active:{eventId}:{accountId} và ZADD reservation_expiry.
# Ca tranh chấp đồng thời (nhiều request cùng ghế, tranh vé cuối) không kiểm chứng được bằng request đơn lẻ;
# dùng load test/integration test. Ở đây chỉ kiểm tra lần lượt: ghế đã giữ bị từ chối, vé không âm.
@baseUrl = http://localhost:8080
@buyerEmail = user@tickeasy.test
@limitedBuyerEmail = other-user@tickeasy.test
@password = P@ssw0rd
@buyerToken = {{loginBuyer.response.body.data.accessToken}}
@limitedBuyerToken = {{loginLimitedBuyer.response.body.data.accessToken}}
@sessionId = 00000000-0000-4000-8000-00000000b401
@cancelledSessionId = 00000000-0000-4000-8000-00000000b402
@pausedSessionId = 00000000-0000-4000-8000-00000000b4b1
@endedSessionId = 00000000-0000-4000-8000-00000000b4c1
@notStartedSessionId = 00000000-0000-4000-8000-00000000b4d1
@missingSessionId = 00000000-0000-4000-8000-00000000b499
@vipTicketTypeId = 00000000-0000-4000-8000-00000000b301
@gaTicketTypeId = 00000000-0000-4000-8000-00000000b302
@lateTicketTypeId = 00000000-0000-4000-8000-00000000b303
@pausedGaTicketTypeId = 00000000-0000-4000-8000-00000000b3b1
@endedGaTicketTypeId = 00000000-0000-4000-8000-00000000b3c1
@notStartedGaTicketTypeId = 00000000-0000-4000-8000-00000000b3d1
@seatA1 = 65b000000000000000000601
@seatA2 = 65b000000000000000000602
@seatA3 = 65b000000000000000000603
@seatA4 = 65b000000000000000000604
@seatA5 = 65b000000000000000000605
@seatA6 = 65b000000000000000000606
@seatB1 = 65b000000000000000000607
@missingSeatId = 65b000000000000000000699

### Đăng nhập người mua
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginBuyer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{buyerEmail}}",
  "password": "{{password}}"
}

### Đăng nhập người mua đã có 3 vé PAID + PENDING_PAYMENT trong sự kiện b01 (còn 1 vé hạn mức)
# @name loginLimitedBuyer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{limitedBuyerEmail}}",
  "password": "{{password}}"
}

### 1. Không chọn vé nào
# Mong đợi 400 BOOKING_ITEMS_REQUIRED.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "seatIds": [],
  "gaItems": []
}

### 2. Thiếu sessionId
# Mong đợi 400 BOOKING_SESSION_ID_INVALID.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "seatIds": ["{{seatA1}}"]
}

### 3. Body snake_case (mock cũ của Web App) không được nhận
# JSON của Booking là camelCase; session_id bị bỏ qua nên thiếu sessionId. Mong đợi 400 BOOKING_SESSION_ID_INVALID.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "session_id": "{{sessionId}}",
  "seat_ids": ["{{seatA1}}"]
}

### 4. seatId sai định dạng
# Mong đợi 400 BOOKING_SEAT_ID_INVALID.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "seatIds": ["A1"]
}

### 5. ticketTypeId sai định dạng
# Mong đợi 400 BOOKING_TICKET_TYPE_ID_INVALID.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "gaItems": [{ "ticketTypeId": "ga", "quantity": 1 }]
}

### 6. quantity = 0 (dưới biên)
# Mong đợi 400 BOOKING_QUANTITY_INVALID. quantity = 11 hoặc thiếu quantity cũng trả mã này.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "gaItems": [{ "ticketTypeId": "{{gaTicketTypeId}}", "quantity": 0 }]
}

### 7. Vượt giới hạn 10 seatIds
# Mong đợi 400 BOOKING_ITEMS_TOO_MANY.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "seatIds": [
    "65b000000000000000000601", "65b000000000000000000602", "65b000000000000000000603",
    "65b000000000000000000604", "65b000000000000000000605", "65b000000000000000000606",
    "65b000000000000000000607", "65b000000000000000000608", "65b000000000000000000609",
    "65b00000000000000000060a", "65b00000000000000000060b"
  ]
}

### 8. Ghế lặp lại (khác hoa thường vẫn là một ghế)
# Mong đợi 400 BOOKING_SEAT_DUPLICATED.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "seatIds": ["{{seatA1}}", "65B000000000000000000601"]
}

### 9. Hạng vé lặp lại trong gaItems
# Mong đợi 400 BOOKING_TICKET_TYPE_DUPLICATED.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "gaItems": [
    { "ticketTypeId": "{{gaTicketTypeId}}", "quantity": 1 },
    { "ticketTypeId": "{{gaTicketTypeId}}", "quantity": 1 }
  ]
}

### 10. Suất không tồn tại
# Mong đợi 404 BOOKING_SESSION_NOT_FOUND.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{missingSessionId}}",
  "gaItems": [{ "ticketTypeId": "{{gaTicketTypeId}}", "quantity": 1 }]
}

### 11. Suất đã hủy
# Mong đợi 409 BOOKING_SESSION_NOT_ON_SALE.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{cancelledSessionId}}",
  "gaItems": [{ "ticketTypeId": "{{gaTicketTypeId}}", "quantity": 1 }]
}

### 12. Sự kiện tạm dừng bán
# Mong đợi 409 BOOKING_SALES_PAUSED.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{pausedSessionId}}",
  "gaItems": [{ "ticketTypeId": "{{pausedGaTicketTypeId}}", "quantity": 1 }]
}

### 13. Đã hết thời gian bán
# Mong đợi 409 BOOKING_SALE_ENDED.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{endedSessionId}}",
  "gaItems": [{ "ticketTypeId": "{{endedGaTicketTypeId}}", "quantity": 1 }]
}

### 14. Chưa mở bán
# Mong đợi 409 BOOKING_SALE_NOT_STARTED.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{notStartedSessionId}}",
  "gaItems": [{ "ticketTypeId": "{{notStartedGaTicketTypeId}}", "quantity": 1 }]
}

### 15. Ghế không có trong suất
# Mong đợi 404 BOOKING_SEAT_NOT_FOUND, message nêu seatId.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "seatIds": ["{{missingSeatId}}"]
}

### 16. Hạng vé của sự kiện khác
# Mong đợi 404 BOOKING_TICKET_TYPE_NOT_FOUND.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "gaItems": [{ "ticketTypeId": "{{pausedGaTicketTypeId}}", "quantity": 1 }]
}

### 17. Hạng vé có ghế số gửi theo số lượng
# Mong đợi 400 BOOKING_TICKET_TYPE_NOT_GA.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "gaItems": [{ "ticketTypeId": "{{vipTicketTypeId}}", "quantity": 1 }]
}

### 18. Hạng vé chưa tới thời gian bán riêng
# Mong đợi 409 BOOKING_TICKET_TYPE_NOT_ON_SALE (Vé muộn mở bán từ 2026-12-01).
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "gaItems": [{ "ticketTypeId": "{{lateTicketTypeId}}", "quantity": 1 }]
}

### 19. Vượt maxPerOrder của hạng vé (VIP tối đa 4 vé/đơn)
# Mong đợi 400 BOOKING_MAX_PER_ORDER_EXCEEDED.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "seatIds": ["{{seatA1}}", "{{seatA2}}", "{{seatA3}}", "{{seatA4}}", "{{seatA5}}"]
}

### 20. Để lại một ghế trống đơn lẻ
# Chọn A2 làm A1 bị kẹp giữa mép hàng và A2. Mong đợi 400 BOOKING_ORPHAN_SEAT, message nêu ghế A1.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "seatIds": ["{{seatA2}}"]
}

### 21. Không đủ vé đứng (còn 3, xin 4)
# Mong đợi 409 BOOKING_TICKETS_SOLD_OUT, message "Only 3 tickets of Vé đứng are left";
# Mong đợi thêm details[0] = {ticketTypeId, remainingQuantity: 3}.
# redis-cli GET inventory_ga:{{sessionId}}:{{gaTicketTypeId}} vẫn "3" (bị từ chối thì Redis không đổi).
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "gaItems": [{ "ticketTypeId": "{{gaTicketTypeId}}", "quantity": 4 }]
}

### 22. Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
POST {{baseUrl}}/api/v1/reservations
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "seatIds": ["{{seatA1}}"]
}

### 23. Happy case: giữ ghế A1 và 1 vé đứng
# Mong đợi 201, header Location: /api/v1/reservations/{reservationId}, data.status = HELD,
# data.expiresAt = thời điểm tạo + 10 phút, data.remainingSeconds khoảng 600, data.serverTime (ISO, gần thời điểm gửi), data.totalQuantity = 2,
# data.currency = VND, data.seats[0].label = A1, listPrice 1500000; data.gaItems[0].quantity = 1.
# Redis sau ca này:
#   redis-cli GET seat_lock:{{sessionId}}:{{seatA1}}                    -> reservationId, TTL khoảng 600
#   redis-cli GET inventory_ga:{{sessionId}}:{{gaTicketTypeId}}         -> "2"
#   redis-cli GET inventory_total:{{sessionId}}                         -> "59"
#   redis-cli HGETALL reservation:{reservationId}                        -> status HELD, accountId, quantity 2
#   redis-cli GET reservation_active:00000000-0000-4000-8000-000000000b01:00000000-0000-0000-0000-0000000000b1
#   redis-cli ZSCORE reservation_expiry {reservationId}                  -> expiresAt (ms)
# @name holdHappy
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "seatIds": ["{{seatA1}}"],
  "gaItems": [{ "ticketTypeId": "{{gaTicketTypeId}}", "quantity": 1 }]
}

### 24. Gửi lặp khi đang có phiên giữ chỗ trong cùng sự kiện
# POST không idempotent: lần gửi lặp không tạo phiên thứ hai. Mong đợi 409 BOOKING_RESERVATION_ALREADY_ACTIVE,
# tồn kho không đổi so với ca 23.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "seatIds": ["{{seatA1}}"],
  "gaItems": [{ "ticketTypeId": "{{gaTicketTypeId}}", "quantity": 1 }]
}

### 25. Ghế vừa có người khác giữ
# Gửi sau ca 23. Mong đợi 409 BOOKING_SEAT_UNAVAILABLE, message "Seat A1 has just been held or sold";
# details[0] = {seatId, label: "A1"}.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{limitedBuyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "seatIds": ["{{seatA1}}"]
}

### 26. Vượt hạn mức tài khoản (PAID 2 + PENDING_PAYMENT 1 + xin 2 > 4)
# Mong đợi 400 BOOKING_TICKET_LIMIT_EXCEEDED, message nêu 4 vé tối đa, 3 vé đã có, 2 vé xin thêm;
# details[0] = {maxTicketsPerAccount: 4, purchasedTicketCount: 3}.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{limitedBuyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "seatIds": ["{{seatA3}}", "{{seatA4}}"]
}

### 27. Biên hạn mức: vừa đủ 4 vé (3 đã có + 1)
# Mong đợi 201, data.totalQuantity = 1; vé đứng còn 1 (inventory_ga -> "1"). Booking-context của tài khoản
# này sau đó có purchasedTicketCount = 3, heldTicketCount = 1, remainingTicketCount = 0.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{limitedBuyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "gaItems": [{ "ticketTypeId": "{{gaTicketTypeId}}", "quantity": 1 }]
}

### 28. Phòng chờ đang bật mà không có thẻ thông hành
# Chuẩn bị: admin bật phòng chờ cho sessionId (post-waiting-room-toggle-request.md, mode ON); dùng tài khoản
# chưa có phiên giữ chỗ (release phiên ở file 05 trước). Mong đợi 403 GATEWAY_ADMISSION_REQUIRED.
# Gửi kèm header X-Queue-Pass: {passId} hợp lệ thì mong đợi 201 và Gateway hủy thẻ sau 201;
# gửi lại cùng passId mong đợi 403 GATEWAY_ADMISSION_REQUIRED. Thẻ vẫn dùng lại được nếu Booking trả 409.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "seatIds": ["{{seatA6}}"]
}

### 29. Tồn kho Redis chưa khởi tạo
# Chuẩn bị: redis-cli DEL inventory_ga:{{sessionId}}:{{gaTicketTypeId}} với tài khoản chưa có phiên giữ chỗ.
# Mong đợi 503 BOOKING_INVENTORY_UNAVAILABLE. Khôi phục bằng mục 4 phần chuẩn bị file 01.
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "gaItems": [{ "ticketTypeId": "{{gaTicketTypeId}}", "quantity": 1 }]
}
