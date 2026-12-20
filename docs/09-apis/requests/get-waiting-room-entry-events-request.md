# Chuyển language mode của file sang HTTP để dùng Send Request nếu editor chưa tự nhận diện.
# Mọi request đi qua Gateway. Gateway lấy userId từ JWT; không tự gửi X-User-*.
# REST Client chỉ hiện response SSE khi stream kết thúc; để xem từng event theo thời gian thực dùng:
#   curl -N -H "Authorization: Bearer <token>" http://localhost:8080/api/v1/waiting-room-entries/<entryId>/events
@baseUrl = http://localhost:8080
@buyerEmail = buyer@example.com
@buyerPassword = change-me
@otherBuyerEmail = other-buyer@example.com
@otherBuyerPassword = change-me
@sessionId = 6650c2f1a1b2c3d4e5f60001

### Đăng nhập bằng tài khoản người mua
# @name loginBuyer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{buyerEmail}}",
  "password": "{{buyerPassword}}"
}

@buyerToken = {{loginBuyer.response.body.data.accessToken}}

### Đăng nhập bằng tài khoản người mua khác
# @name loginOtherBuyer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{otherBuyerEmail}}",
  "password": "{{otherBuyerPassword}}"
}

@otherBuyerToken = {{loginOtherBuyer.response.body.data.accessToken}}

### Vào phòng chờ để lấy entryId
# Chuẩn bị: phòng chờ của suất diễn đang bật để lượt ở trạng thái WAITING.
# @name createEntry
POST {{baseUrl}}/api/v1/waiting-room-entries
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}"
}

@entryId = {{createEntry.response.body.data.entryId}}

### Theo dõi lượt qua SSE
# Mong đợi: 200 text/event-stream. Event đầu tiên là trạng thái hiện tại, sau đó mỗi chu kỳ
# (WAITING_ROOM_EVENT_INTERVAL, mặc định 5 giây) Gateway đẩy một event:
# - event:PRE_QUEUE, data.status = PRE_QUEUE trước giờ mở bán (data.saleStartAt); đúng giờ mở bán chuyển sang
#   POSITION_UPDATE sau khi bốc thứ tự.
# - event:POSITION_UPDATE, data.status = WAITING, position giảm dần; data.salesPaused = true khi sự kiện đang
#   tạm dừng bán (vẫn giữ vị trí, chưa ai được vào).
# - event:ADMITTED kèm passId, passExpiresAt rồi đóng stream.
# - event:SOLD_OUT khi tồn kho về 0, event:CANCELLED khi suất bị hủy, rồi đóng stream.
# - event:EXPIRED khi lượt hoặc passId hết hạn, hoặc người mua rời phòng chờ quá 2 phút, rồi đóng stream.
# Stream đang mở cũng là heartbeat: Gateway làm mới sự có mặt của người mua mỗi 30 giây.
# Stream tự đóng sau WAITING_ROOM_EVENT_STREAM_TIMEOUT (mặc định 30 phút); EventSource tự kết nối lại.
GET {{baseUrl}}/api/v1/waiting-room-entries/{{entryId}}/events
Authorization: Bearer {{buyerToken}}
Accept: text/event-stream

### Lượt đã kết thúc
# Chuẩn bị: lượt đã ADMITTED, SOLD_OUT, CANCELLED hoặc EXPIRED.
# Mong đợi: 200, đúng một event mô tả trạng thái cuối rồi đóng stream.
GET {{baseUrl}}/api/v1/waiting-room-entries/{{entryId}}/events
Authorization: Bearer {{buyerToken}}
Accept: text/event-stream

### Lượt của người mua khác
# Mong đợi: 404 ERR_WAITING_ROOM_ENTRY_NOT_FOUND dạng JSON, không mở stream.
# Redis lỗi trước event đầu tiên: 503 ERR_WAITING_ROOM_UNAVAILABLE dạng JSON; lỗi giữa stream chỉ bỏ qua một chu kỳ.
GET {{baseUrl}}/api/v1/waiting-room-entries/{{entryId}}/events
Authorization: Bearer {{otherBuyerToken}}
Accept: text/event-stream

### Không có access token
# Mong đợi: 401 ERR_UNAUTHORIZED tại Gateway.
GET {{baseUrl}}/api/v1/waiting-room-entries/{{entryId}}/events
Accept: text/event-stream
