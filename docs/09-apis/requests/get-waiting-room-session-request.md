# Chuyển language mode của file sang HTTP để dùng Send Request nếu editor chưa tự nhận diện.
# Mọi request đi qua Gateway. Gateway lấy userId và vai trò từ JWT; không tự gửi X-User-*.
# API: GET /api/v1/admin/waiting-room/sessions/{sessionId} - đọc phòng chờ của một suất diễn.
# Chế độ lưu trong Redis theo suất diễn (waiting_room:state:{sessionId}, không có TTL), nên chế độ đặt khi
# sự kiện còn "chuẩn bị bán" (Catalog APPROVED) vẫn giữ nguyên khi sự kiện chuyển sang đang bán (PUBLISHED).
# Chỉ tài khoản có vai trò PLATFORM_ADMIN được gọi.
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@sessionId = 6650c2f1a1b2c3d4e5f60001
@adminToken = {{loginAdmin.response.body.data.accessToken}}
@buyerToken = {{loginBuyer.response.body.data.accessToken}}

### Đăng nhập bằng tài khoản quản lý nền tảng
# @name loginAdmin
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "admin@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập bằng tài khoản không phải admin
# @name loginBuyer
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "rep@tickeasy.test",
  "password": "{{password}}"
}

### 1. Suất chưa từng đổi chế độ
# Mong đợi: 200, data.mode = AUTO, data.enabled = false khi sự kiện tắt phòng chờ
# (data.eventWaitingRoomEnabled = false), không có cảnh báo và hàng chờ rỗng.
GET {{baseUrl}}/api/v1/admin/waiting-room/sessions/{{sessionId}}
Authorization: Bearer {{adminToken}}

### 2. Bật thủ công khi sự kiện còn chuẩn bị bán
# Mong đợi: 200, data.mode = ON, data.enabled = true.
POST {{baseUrl}}/api/v1/admin/waiting-room/sessions/{{sessionId}}/toggle
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "mode": "ON"
}

### 3. Đọc lại sau khi sự kiện đến giờ mở bán (EventSaleOpeningScheduler chuyển sang PUBLISHED)
# Mong đợi: 200, data.mode = ON (giữ nguyên chế độ đã đặt ở bước 2), data.enabled = true.
GET {{baseUrl}}/api/v1/admin/waiting-room/sessions/{{sessionId}}
Authorization: Bearer {{adminToken}}

### 4. sessionId sai định dạng
# Mong đợi: 400 ERR_WAITING_ROOM_SESSION_ID_INVALID.
GET {{baseUrl}}/api/v1/admin/waiting-room/sessions/bad%20id
Authorization: Bearer {{adminToken}}

### 5. Tài khoản không có vai trò PLATFORM_ADMIN
# Mong đợi: 403 ERR_WAITING_ROOM_ADMIN_REQUIRED.
GET {{baseUrl}}/api/v1/admin/waiting-room/sessions/{{sessionId}}
Authorization: Bearer {{buyerToken}}

### 6. Không có access token
# Mong đợi: 401 ERR_UNAUTHORIZED tại Gateway.
GET {{baseUrl}}/api/v1/admin/waiting-room/sessions/{{sessionId}}
