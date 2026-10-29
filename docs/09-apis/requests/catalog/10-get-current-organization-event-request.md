# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@eventManagerEmail = event-manager@tickeasy.test
@checkerEmail = checker@tickeasy.test
@memberEmail = user@tickeasy.test
@memberPassword = P@ssw0rd
@accessToken = {{loginOrganizer.response.body.data.accessToken}}
@eventManagerToken = {{loginEventManager.response.body.data.accessToken}}
@checkerToken = {{loginChecker.response.body.data.accessToken}}
@otherRoleToken = {{loginMember.response.body.data.accessToken}}
@eventId = 00000000-0000-4000-8000-000000000012
@unassignedEventId = 00000000-0000-4000-8000-000000000013
@otherOrgEventId = 00000000-0000-4000-8000-000000000018
@missingEventId = 00000000-0000-4000-8000-000000000099
@categoryId = 507f1f77bcf86cd799439001
@seatMapId = 507f1f77bcf86cd799439023
@lockedSeatMapId = 507f1f77bcf86cd799439014
@otherOrgSeatMapId = 507f1f77bcf86cd799439015
@missingSeatMapId = 507f1f77bcf86cd799439099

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

### Chi tiết
# Chuẩn bị eventId thuộc org. Mong đợi 200 data, UUID cho id/orgId/createdBy.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}
Authorization: Bearer {{accessToken}}

### Nhân viên đã gán
# Chuẩn bị eventId đã gán cho EVENT_MANAGER. Mong đợi 200.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}
Authorization: Bearer {{eventManagerToken}}

### Soát vé đã gán
# Chuẩn bị eventId đã gán cho CHECKIN_STAFF. Mong đợi 200.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}
Authorization: Bearer {{checkerToken}}

### Nhân viên chưa gán
# unassignedEventId tồn tại trong cùng org nhưng chưa gán token này. Mong đợi 403 ERR_FORBIDDEN.
GET {{baseUrl}}/api/v1/organizations/current/events/{{unassignedEventId}}
Authorization: Bearer {{eventManagerToken}}

### Khác tổ chức
# Mong đợi 404 CATALOG_EVENT_NOT_FOUND, không tiết lộ dữ liệu org khác.
GET {{baseUrl}}/api/v1/organizations/current/events/{{otherOrgEventId}}
Authorization: Bearer {{accessToken}}

### Không tồn tại hoặc đã xóa mềm
# Mong đợi 404 CATALOG_EVENT_NOT_FOUND.
GET {{baseUrl}}/api/v1/organizations/current/events/{{missingEventId}}
Authorization: Bearer {{accessToken}}

### ObjectId cũ không còn hợp lệ
# Mong đợi 400 CATALOG_EVENT_ID_INVALID.
GET {{baseUrl}}/api/v1/organizations/current/events/507f1f77bcf86cd799439012
Authorization: Bearer {{accessToken}}

### Sai UUID
# Mong đợi 400 CATALOG_EVENT_ID_INVALID.
GET {{baseUrl}}/api/v1/organizations/current/events/not-a-uuid
Authorization: Bearer {{accessToken}}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}
