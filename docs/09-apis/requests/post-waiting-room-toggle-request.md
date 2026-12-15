# Chuyển language mode của file sang HTTP để dùng Send Request nếu editor chưa tự nhận diện.
# Mọi request đi qua Gateway. Gateway lấy userId và vai trò từ JWT; không tự gửi X-User-*.
# Chỉ tài khoản có vai trò PLATFORM_ADMIN được gọi.
@baseUrl = http://localhost:8080
@adminEmail = admin@example.com
@adminPassword = change-me
@buyerEmail = buyer@example.com
@buyerPassword = change-me
@sessionId = 6650c2f1a1b2c3d4e5f60001

### Đăng nhập bằng tài khoản quản lý nền tảng
# Chuẩn bị: token phải mang role PLATFORM_ADMIN. Nếu Identity chưa cấp được vai trò này, dán access token
# admin trực tiếp vào biến adminToken bên dưới.
# @name loginAdmin
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{adminEmail}}",
  "password": "{{adminPassword}}"
}

@adminToken = {{loginAdmin.response.body.data.accessToken}}

### Đăng nhập bằng tài khoản người mua
# @name loginBuyer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{buyerEmail}}",
  "password": "{{buyerPassword}}"
}

@buyerToken = {{loginBuyer.response.body.data.accessToken}}

### Bật phòng chờ thủ công trước giờ mở bán
# Mong đợi: 200, data.mode = ON, data.enabled = true. Người mua vào sau đó được xếp hàng, trừ khi hàng
# đợi đang trống và đợt xả của chu kỳ hiện tại còn chỗ thì được cấp pass ngay.
POST {{baseUrl}}/api/v1/admin/waiting-room/sessions/{{sessionId}}/toggle
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "mode": "ON"
}

### Tắt phòng chờ thủ công
# Lệnh thủ công ghi đè cảnh báo SigNoz và thiết lập phòng chờ của sự kiện, kể cả khi
# activeSessionAlerts, activeGlobalAlerts > 0 hoặc eventWaitingRoomEnabled = true.
# Người mua mới được cấp passId ngay; người đang trong hàng vẫn được xả dần theo đợt.
# Mong đợi: 200, data.mode = OFF, data.enabled = false.
POST {{baseUrl}}/api/v1/admin/waiting-room/sessions/{{sessionId}}/toggle
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "mode": "OFF"
}

### Trả về chế độ tự động
# Mong đợi: 200, data.mode = AUTO. data.enabled = true khi sự kiện bật phòng chờ
# (data.eventWaitingRoomEnabled = true), có cảnh báo firing hoặc hàng chờ chưa rỗng.
POST {{baseUrl}}/api/v1/admin/waiting-room/sessions/{{sessionId}}/toggle
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "mode": "AUTO"
}

### mode không hợp lệ
# Mong đợi: 400 ERR_WAITING_ROOM_MODE_INVALID.
POST {{baseUrl}}/api/v1/admin/waiting-room/sessions/{{sessionId}}/toggle
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "mode": "MAYBE"
}

### Thiếu mode
# Mong đợi: 400 ERR_WAITING_ROOM_MODE_INVALID.
POST {{baseUrl}}/api/v1/admin/waiting-room/sessions/{{sessionId}}/toggle
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{}

### sessionId sai định dạng
# Mong đợi: 400 ERR_WAITING_ROOM_SESSION_ID_INVALID.
POST {{baseUrl}}/api/v1/admin/waiting-room/sessions/bad%20id/toggle
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "mode": "ON"
}

### Tài khoản không có vai trò PLATFORM_ADMIN
# Mong đợi: 403 ERR_WAITING_ROOM_ADMIN_REQUIRED.
POST {{baseUrl}}/api/v1/admin/waiting-room/sessions/{{sessionId}}/toggle
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "mode": "ON"
}

### Không có access token
# Mong đợi: 401 ERR_UNAUTHORIZED tại Gateway.
POST {{baseUrl}}/api/v1/admin/waiting-room/sessions/{{sessionId}}/toggle
Content-Type: application/json

{
  "mode": "ON"
}
