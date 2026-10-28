# Chuyển language mode của file sang HTTP để dùng Send Request nếu editor chưa tự nhận diện.
# Mọi request đi qua Gateway. Gateway lấy userId từ JWT; không tự gửi X-User-*.
@baseUrl = http://localhost:8080
@buyerEmail = buyer@example.com
@buyerPassword = change-me
@otherBuyerEmail = other-buyer@example.com
@otherBuyerPassword = change-me
@sessionId = 6650c2f1a1b2c3d4e5f60001
@unknownEntryId = 00000000-0000-0000-0000-000000000000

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
# @name createEntry
POST {{baseUrl}}/api/v1/waiting-room-entries
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}"
}

@entryId = {{createEntry.response.body.data.entryId}}

### Xem lượt của mình
# Mong đợi: 200.
# - WAITING: position, estimatedWaitSeconds, remainingTickets (null khi Booking chưa ghi inventory_total).
# - ADMITTED: passId, passExpiresAt.
# - EXPIRED: passId đã hết hạn hoặc đã dùng để giữ chỗ thành công.
# - SOLD_OUT: suất diễn hết vé trong lúc đang chờ.
GET {{baseUrl}}/api/v1/waiting-room-entries/{{entryId}}
Authorization: Bearer {{buyerToken}}
Accept: application/json

### Lượt của người mua khác
# Mong đợi: 404 ERR_WAITING_ROOM_ENTRY_NOT_FOUND (không lộ sự tồn tại).
GET {{baseUrl}}/api/v1/waiting-room-entries/{{entryId}}
Authorization: Bearer {{otherBuyerToken}}
Accept: application/json

### Lượt không tồn tại hoặc đã hết hạn lưu
# Mong đợi: 404 ERR_WAITING_ROOM_ENTRY_NOT_FOUND.
GET {{baseUrl}}/api/v1/waiting-room-entries/{{unknownEntryId}}
Authorization: Bearer {{buyerToken}}
Accept: application/json

### entryId sai định dạng
# Mong đợi: 404 ERR_WAITING_ROOM_ENTRY_NOT_FOUND.
GET {{baseUrl}}/api/v1/waiting-room-entries/not-a-uuid
Authorization: Bearer {{buyerToken}}
Accept: application/json

### Không có access token
# Mong đợi: 401 ERR_UNAUTHORIZED tại Gateway.
GET {{baseUrl}}/api/v1/waiting-room-entries/{{entryId}}
Accept: application/json

### Giả mạo X-User-Id của chủ lượt
# Gateway xóa header này và chỉ lấy userId từ JWT, nên header giả không có tác dụng.
# Mong đợi: 401 ERR_UNAUTHORIZED.
GET {{baseUrl}}/api/v1/waiting-room-entries/{{entryId}}
X-User-Id: 11111111-1111-1111-1111-111111111111
Accept: application/json
