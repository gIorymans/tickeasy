# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: gửi 4 request "Chuẩn bị" trong 01-get-event-session-booking-context-request.md.
# Trạng thái ghế đọc trực tiếp Redis mỗi lần gọi: SOLD từ seat_state:{sessionId}, HELD khi còn
# seat_lock:{sessionId}:{seatId}; chỉ bố cục ghế được cache (booking:seats:v2:{sessionId}, 5 phút).
@baseUrl = http://localhost:8080
@buyerEmail = user@tickeasy.test
@password = P@ssw0rd
@buyerToken = {{loginBuyer.response.body.data.accessToken}}
@sessionId = 00000000-0000-4000-8000-00000000b401
@pausedSessionId = 00000000-0000-4000-8000-00000000b4b1
@missingSessionId = 00000000-0000-4000-8000-00000000b499

### Đăng nhập người mua
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginBuyer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{buyerEmail}}",
  "password": "{{password}}"
}

### 1. Happy case: toàn bộ ghế của suất
# Mong đợi 200, header Cache-Control: no-store, data là mảng 8 ghế A1-A6, B1-B2; mỗi phần tử có seatId, zoneId = ZONE_VIP,
# ticketTypeId = 00000000-0000-4000-8000-00000000b301, rowLabel, colNumber, label, x, y, status = AVAILABLE (khi chưa ai giữ).
# x, y là vị trí trên canvas sơ đồ: A1 = 40,40; A2 = 80,40 ... A6 = 240,40; B1 = 40,80; B2 = 80,80.
# Ghế của snapshot cũ không gửi x, y thì x và y vắng mặt (null).
GET {{baseUrl}}/api/v1/event-sessions/{{sessionId}}/seats
Authorization: Bearer {{buyerToken}}

### 2. Lọc theo phân khu
# Mong đợi 200, 8 ghế ZONE_VIP.
GET {{baseUrl}}/api/v1/event-sessions/{{sessionId}}/seats?zoneId=ZONE_VIP
Authorization: Bearer {{buyerToken}}

### 3. Phân khu không có ghế số (vé đứng) hoặc không tồn tại
# Mong đợi 200, data = [].
GET {{baseUrl}}/api/v1/event-sessions/{{sessionId}}/seats?zoneId=ZONE_GA
Authorization: Bearer {{buyerToken}}

### 4. Ghế đang được giữ chuyển HELD gần thời gian thực
# Chuẩn bị: gửi ca 1 của file 03 (giữ A1). Mong đợi A1 status = HELD, các ghế khác AVAILABLE.
# Sau DELETE ở file 05 hoặc khi hết 10 phút (khóa ghế hết TTL), A1 trở lại AVAILABLE.
GET {{baseUrl}}/api/v1/event-sessions/{{sessionId}}/seats?zoneId=ZONE_VIP
Authorization: Bearer {{buyerToken}}

### 5. Ghế đã bán
# Chuẩn bị: redis-cli HSET seat_state:{{sessionId}} 65b000000000000000000606 SOLD
# Mong đợi A6 status = SOLD. Đặt lại: redis-cli HSET seat_state:{{sessionId}} 65b000000000000000000606 AVAILABLE
GET {{baseUrl}}/api/v1/event-sessions/{{sessionId}}/seats
Authorization: Bearer {{buyerToken}}

### 6. Suất chỉ có vé đứng
# Mong đợi 200, data = [].
GET {{baseUrl}}/api/v1/event-sessions/{{pausedSessionId}}/seats
Authorization: Bearer {{buyerToken}}

### 7. Biên: zoneId dài đúng 100 ký tự
# Mong đợi 200, data = [].
GET {{baseUrl}}/api/v1/event-sessions/{{sessionId}}/seats?zoneId=ZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ
Authorization: Bearer {{buyerToken}}

### 8. zoneId vượt 100 ký tự
# Mong đợi 400 BOOKING_ZONE_ID_INVALID.
GET {{baseUrl}}/api/v1/event-sessions/{{sessionId}}/seats?zoneId=ZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ
Authorization: Bearer {{buyerToken}}

### 9. zoneId rỗng
# Mong đợi 400 BOOKING_ZONE_ID_INVALID.
GET {{baseUrl}}/api/v1/event-sessions/{{sessionId}}/seats?zoneId=
Authorization: Bearer {{buyerToken}}

### 10. Suất không tồn tại
# Mong đợi 404 BOOKING_SESSION_NOT_FOUND.
GET {{baseUrl}}/api/v1/event-sessions/{{missingSessionId}}/seats
Authorization: Bearer {{buyerToken}}

### 11. sessionId sai định dạng
# Mong đợi 400 BOOKING_SESSION_ID_INVALID.
GET {{baseUrl}}/api/v1/event-sessions/not-a-uuid/seats
Authorization: Bearer {{buyerToken}}

### 12. Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
GET {{baseUrl}}/api/v1/event-sessions/{{sessionId}}/seats
