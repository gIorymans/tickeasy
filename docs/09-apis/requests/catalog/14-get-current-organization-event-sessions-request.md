# Chuyển language mode của file sang HTTP để dùng Send Request nếu editor chưa tự nhận diện.
# Chuẩn bị fixture riêng theo README.md cùng thư mục; điền ID thực tế trước khi gửi.
# Mọi request đi qua Gateway; không tự gửi X-User-* hoặc X-Organization-Id.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@checkerEmail = checker@tickeasy.test
@checkerPassword = P@ssw0rd
@memberEmail = user@tickeasy.test
@memberPassword = P@ssw0rd
@organizerToken = {{loginOrganizer.response.body.data.accessToken}}
@checkerToken = {{loginChecker.response.body.data.accessToken}}
@memberToken = {{loginMember.response.body.data.accessToken}}
@eventId = 00000000-0000-4000-8000-000000000031
@reviewedEventId = 00000000-0000-4000-8000-000000000012
@missingEventId = 00000000-0000-4000-8000-000000000099
@sessionId = 00000000-0000-4000-8000-000000000a42
@missingSessionId = 00000000-0000-4000-8000-000000000a99
@seatMapId = 507f1f77bcf86cd799439041
@missingSeatMapId = 507f1f77bcf86cd799439099

# Chuẩn bị fixture riêng theo Catalog README; dùng dữ liệu dành cho kiểm tra thủ công.
# MongoDB phải là replica set rs0. Các request ghi chỉ dùng dữ liệu kiểm tra thủ công.
# Một request đơn lẻ không xác minh được concurrency; chưa gửi các request này.

### Đăng nhập bằng tài khoản ban tổ chức
# Chuẩn bị: membership ACTIVE, vai trò ORG_MANAGER thuộc tổ chức của fixture.
# Mong đợi: 200, data.accessToken. Gửi trước các request dùng organizerToken.
# @name loginOrganizer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{organizerEmail}}",
  "password": "{{organizerPassword}}"
}

### Đăng nhập bằng tài khoản nhân viên soát vé
# Chuẩn bị: membership ACTIVE, vai trò CHECKIN_STAFF cùng tổ chức, đã được gán eventId.
# Mong đợi: 200, data.accessToken. Gửi trước các request dùng checkerToken.
# @name loginChecker
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{checkerEmail}}",
  "password": "{{checkerPassword}}"
}

### Đăng nhập bằng tài khoản không thuộc tổ chức nào
# Dùng cho trường hợp sai quyền. Mong đợi: 200, data.accessToken.
# @name loginMember
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{memberEmail}}",
  "password": "{{memberPassword}}"
}

### 200: thành công; kiểm tra data theo contract OpenAPI.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions
Authorization: Bearer {{organizerToken}}

### 200: thành công; kiểm tra data theo contract OpenAPI.
GET {{baseUrl}}/api/v1/organizations/current/events/{{reviewedEventId}}/sessions
Authorization: Bearer {{checkerToken}}

### 404 CATALOG_EVENT_NOT_FOUND: không tìm thấy hoặc tài nguyên thuộc tổ chức/sự kiện khác.
GET {{baseUrl}}/api/v1/organizations/current/events/{{missingEventId}}/sessions
Authorization: Bearer {{organizerToken}}

### 400 CATALOG_EVENT_ID_INVALID: dữ liệu đầu vào không hợp lệ theo nội dung request bên dưới.
GET {{baseUrl}}/api/v1/organizations/current/events/not-a-uuid/sessions
Authorization: Bearer {{organizerToken}}

### 401: thiếu token.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions

### 403 ERR_FORBIDDEN: vai trò người mua không nằm trong @RequireRole.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions
Authorization: Bearer {{memberToken}}
