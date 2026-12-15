# Chuyển language mode của file sang HTTP để dùng Send Request nếu editor chưa tự nhận diện.
# Mọi request đi qua Gateway. Phòng chờ do chính Gateway xử lý trên Redis, không chuyển tiếp xuống service nào.
# Gateway lấy userId từ JWT; không tự gửi X-User-*.
# Mọi API phòng chờ trả 503 ERR_WAITING_ROOM_UNAVAILABLE sau khoảng 2 giây (REDIS_TIMEOUT) nếu Redis không phản hồi.
@baseUrl = http://localhost:8080
@buyerEmail = buyer@example.com
@buyerPassword = change-me
@sessionId = 6650c2f1a1b2c3d4e5f60001
@soldOutSessionId = 6650c2f1a1b2c3d4e5f60002
@preSaleSessionId = 6650c2f1a1b2c3d4e5f60003

### Đăng nhập bằng tài khoản người mua
# @name loginBuyer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{buyerEmail}}",
  "password": "{{buyerPassword}}"
}

@buyerToken = {{loginBuyer.response.body.data.accessToken}}

### Vào phòng chờ khi phòng chờ đang tắt
# Chuẩn bị: suất diễn ở chế độ AUTO, không có cảnh báo SigNoz đang firing và hàng chờ rỗng.
# Mong đợi: 201, data.status = ADMITTED, có passId và passExpiresAt (TTL mặc định 5 phút).
# @name createEntry
POST {{baseUrl}}/api/v1/waiting-room-entries
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}"
}

@entryId = {{createEntry.response.body.data.entryId}}

### Vào lại cùng suất diễn (tải lại trang, mở tab khác)
# Mong đợi: 200, trả lại đúng entryId trước đó; không tạo lượt mới, không mất vị trí.
POST {{baseUrl}}/api/v1/waiting-room-entries
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}"
}

### Vào phòng chờ khi phòng chờ đang bật
# Chuẩn bị: admin bật phòng chờ (post-waiting-room-toggle-request.md, mode ON) hoặc SigNoz gửi cảnh báo firing,
# và tài khoản chưa có lượt còn hiệu lực cho suất diễn.
# Mong đợi khi đã có người đang chờ, hoặc chu kỳ xả hiện tại đã cấp đủ admission-batch-size lượt:
# 201, data.status = WAITING, có position, estimatedWaitSeconds; passId = null.
# Mong đợi khi hàng đợi trống và chu kỳ hiện tại còn chỗ: 201, data.status = ADMITTED, có passId và
# passExpiresAt; lượt này được tính vào đợt xả của chu kỳ đó. Để thấy WAITING khi thử một mình,
# đặt WAITING_ROOM_ADMISSION_BATCH_SIZE=1 rồi gửi request này từ hai tài khoản trong cùng chu kỳ.
POST {{baseUrl}}/api/v1/waiting-room-entries
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}"
}

### Suất diễn đã hết vé khi phòng chờ đang bật
# Chuẩn bị: phòng chờ của soldOutSessionId đang bật và Redis có inventory_total:{soldOutSessionId} = 0.
# Mong đợi: 200, data.status = SOLD_OUT, entryId = null, remainingTickets = 0.
POST {{baseUrl}}/api/v1/waiting-room-entries
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{soldOutSessionId}}"
}

### Vào hàng chờ trước giờ mở bán
# Chuẩn bị: preSaleSessionId thuộc sự kiện bật phòng chờ (Booking đã ghi event_waiting_room:{preSaleSessionId}),
# còn dưới 30 phút (WAITING_ROOM_PRE_QUEUE_WINDOW) đến giờ mở bán.
# Mong đợi: 201, data.status = PRE_QUEUE, position = null, data.saleStartAt là giờ mở bán. Đúng giờ mở bán,
# thứ tự được bốc ngẫu nhiên; lượt chuyển sang WAITING. Không mở SSE hoặc gọi lại trong 2 phút
# (WAITING_ROOM_PRESENCE_TIMEOUT) thì lượt thành EXPIRED.
# Gửi sớm hơn 30 phút trước giờ mở bán, hoặc khi admin đặt mode OFF: 409 ERR_WAITING_ROOM_NOT_OPEN.
# Suất đã bị hủy: 200, data.status = CANCELLED, entryId = null.
POST {{baseUrl}}/api/v1/waiting-room-entries
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{preSaleSessionId}}"
}

### sessionId sai định dạng
# Chỉ chấp nhận chữ, số và dấu gạch ngang, tối đa 64 ký tự.
# Mong đợi: 400 ERR_WAITING_ROOM_SESSION_ID_INVALID.
POST {{baseUrl}}/api/v1/waiting-room-entries
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "bad id!"
}

### Thiếu sessionId
# Mong đợi: 400 ERR_WAITING_ROOM_SESSION_ID_INVALID.
POST {{baseUrl}}/api/v1/waiting-room-entries
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{}

### Body không phải JSON hợp lệ
# Mong đợi: 400 ERR_MALFORMED_REQUEST.
POST {{baseUrl}}/api/v1/waiting-room-entries
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{

### Không có access token
# Mong đợi: 401 ERR_UNAUTHORIZED tại Gateway.
POST {{baseUrl}}/api/v1/waiting-room-entries
Content-Type: application/json

{
  "sessionId": "{{sessionId}}"
}
