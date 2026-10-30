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

### Danh sách
# Mong đợi 200 SUCCESS, data.content gồm id/slug/name/bannerUrl/status; data có page/size/totalElements/totalPages.
GET {{baseUrl}}/api/v1/organizations/current/events?page=0&size=20
Authorization: Bearer {{accessToken}}

### Lọc trạng thái
# Mong đợi 200, chỉ DRAFT của tổ chức hiện tại, loại event đã xóa mềm.
GET {{baseUrl}}/api/v1/organizations/current/events?status=DRAFT&size=1
Authorization: Bearer {{accessToken}}

### Biên trang
# Mong đợi 200, size tối đa 100.
GET {{baseUrl}}/api/v1/organizations/current/events?page=0&size=100
Authorization: Bearer {{accessToken}}

### Trang âm
# Mong đợi 400 ERR_PAGE_INDEX.
GET {{baseUrl}}/api/v1/organizations/current/events?page=-1
Authorization: Bearer {{accessToken}}

### Kích thước bằng 0
# Mong đợi 400 ERR_PAGE_SIZE.
GET {{baseUrl}}/api/v1/organizations/current/events?size=0
Authorization: Bearer {{accessToken}}

### Vượt kích thước
# Mong đợi 400 ERR_PAGE_SIZE.
GET {{baseUrl}}/api/v1/organizations/current/events?size=101
Authorization: Bearer {{accessToken}}

### Sai kiểu trang
# Mong đợi 400 ERR_REQUEST_PARAMETER_TYPE_INVALID.
GET {{baseUrl}}/api/v1/organizations/current/events?page=abc
Authorization: Bearer {{accessToken}}

### Sai enum
# Mong đợi 400 CATALOG_EVENT_STATUS_INVALID.
GET {{baseUrl}}/api/v1/organizations/current/events?status=UNKNOWN
Authorization: Bearer {{accessToken}}

### Directory cho nhân viên quản lý
# EVENT_MANAGER active; mong đợi 200, directory toàn org, không có description/chính sách/phí.
GET {{baseUrl}}/api/v1/organizations/current/events
Authorization: Bearer {{eventManagerToken}}

### Directory cho nhân viên soát vé
# CHECKIN_STAFF active; mong đợi 200, cùng schema tóm tắt; không cấp quyền xem detail event chưa gán.
GET {{baseUrl}}/api/v1/organizations/current/events
Authorization: Bearer {{checkerToken}}

### Người không thuộc tổ chức
# Tài khoản không có vai trò trong tổ chức; mong đợi 403 ERR_FORBIDDEN.
GET {{baseUrl}}/api/v1/organizations/current/events
Authorization: Bearer {{otherRoleToken}}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED.
GET {{baseUrl}}/api/v1/organizations/current/events
