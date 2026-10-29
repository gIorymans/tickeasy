# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
@baseUrl = http://localhost:8080
@eventManagerEmail = event-manager@tickeasy.test
@checkerEmail = checker@tickeasy.test
@accessToken = {{loginOrganizer.response.body.data.accessToken}}
@eventManagerToken = {{loginEventManager.response.body.data.accessToken}}
@checkerToken = {{loginChecker.response.body.data.accessToken}}
@otherRoleToken = {{loginMember.response.body.data.accessToken}}
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@memberEmail = user@tickeasy.test
@memberPassword = P@ssw0rd
@eventId = 00000000-0000-4000-8000-000000000012
@unassignedEventId = 00000000-0000-4000-8000-000000000013
@otherOrgEventId = 00000000-0000-4000-8000-000000000018
@missingEventId = 00000000-0000-4000-8000-000000000099
@categoryId = 507f1f77bcf86cd799439001
@seatMapId = 507f1f77bcf86cd799439023
@lockedSeatMapId = 507f1f77bcf86cd799439014
@otherOrgSeatMapId = 507f1f77bcf86cd799439015
@missingSeatMapId = 507f1f77bcf86cd799439099
# Chuẩn bị sơ đồ qua 03-post-seat-maps-request.md, thay seatMapId bằng data.id thực tế.
# Duplicate giữ eventId nguồn; bản sao unlocked, ID map/seat mới, zones và ghế độc lập.
# POST không hỗ trợ idempotency; mỗi lần gửi thành công tạo bản sao mới.
# Không xác minh snapshot/concurrency bằng request đơn lẻ; tránh sửa nguồn trong khi gửi thủ công.

### Đăng nhập quản lý tổ chức
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginOrganizer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{organizerEmail}}",
  "password": "{{organizerPassword}}"
}

### Đăng nhập nhân viên quản lý sự kiện
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginEventManager
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{eventManagerEmail}}",
  "password": "{{organizerPassword}}"
}

### Đăng nhập nhân viên soát vé
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginChecker
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{checkerEmail}}",
  "password": "{{organizerPassword}}"
}

### Đăng nhập người mua vé không thuộc tổ chức
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginMember
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{memberEmail}}",
  "password": "{{memberPassword}}"
}

### Nhân bản
# Tác động: tạo map và seat mới. Mong đợi 201, Location và data.id ObjectId, data.eventId UUID.
# @name duplicateMap
POST {{baseUrl}}/api/v1/organizations/current/seat-maps/{{seatMapId}}/duplicates
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "name": "Bản sao dùng kiểm tra thủ công"
}

### Nhân bản nguồn khóa
# lockedSeatMapId thuộc org, isLocked=true. Tác động: tạo bản sao unlocked. Mong đợi 201.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps/{{lockedSeatMapId}}/duplicates
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "name": "Bản sao dùng kiểm tra thủ công"
}

### Nhân viên được gán
# EVENT_MANAGER được gán event nguồn; tác động: thêm bản sao. Mong đợi 201.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps/{{seatMapId}}/duplicates
Authorization: Bearer {{eventManagerToken}}
Content-Type: application/json

{
  "name": "Bản sao dùng kiểm tra thủ công"
}

### Thiếu tên
# Mong đợi 400 CATALOG_SEAT_MAP_NAME_REQUIRED.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps/{{seatMapId}}/duplicates
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{}

### Tên null
# Mong đợi 400 CATALOG_SEAT_MAP_NAME_REQUIRED.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps/{{seatMapId}}/duplicates
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "name": null
}

### Tên chỉ khoảng trắng
# Mong đợi 400 CATALOG_SEAT_MAP_NAME_REQUIRED.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps/{{seatMapId}}/duplicates
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "name": "   "
}

### Tên 256 ký tự
# Mong đợi 400 CATALOG_SEAT_MAP_NAME_TOO_LONG.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps/{{seatMapId}}/duplicates
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "name": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
}

### Sai kiểu tên
# Mong đợi 400 CATALOG_REQUEST_BODY_INVALID nếu body không parse được; Jackson có thể ép scalar thành chuỗi theo cấu hình hiện hành.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps/{{seatMapId}}/duplicates
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{"name":{}}

### Nguồn không tồn tại
# Mong đợi 404 CATALOG_SEAT_MAP_NOT_FOUND.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps/{{missingSeatMapId}}/duplicates
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "name": "Bản sao dùng kiểm tra thủ công"
}

### Nguồn khác tổ chức
# Mong đợi 404 CATALOG_SEAT_MAP_NOT_FOUND.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps/{{otherOrgSeatMapId}}/duplicates
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "name": "Bản sao dùng kiểm tra thủ công"
}

### Sai seatMapId
# Mong đợi 400 CATALOG_SEAT_MAP_ID_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps/not-an-object-id/duplicates
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "name": "Bản sao dùng kiểm tra thủ công"
}

### Soát vé không được nhân bản
# Mong đợi 403 ERR_FORBIDDEN.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps/{{seatMapId}}/duplicates
Authorization: Bearer {{checkerToken}}
Content-Type: application/json

{
  "name": "Bản sao dùng kiểm tra thủ công"
}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps/{{seatMapId}}/duplicates
Content-Type: application/json

{
  "name": "Bản sao dùng kiểm tra thủ công"
}
