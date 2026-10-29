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
@reviewedEventId = 00000000-0000-4000-8000-000000000014
@missingEventId = 00000000-0000-4000-8000-000000000099
@sessionId = 507f1f77bcf86cd799439042
@missingSessionId = 507f1f77bcf86cd799439099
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
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/seat-map
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"seatMapId":"{{seatMapId}}"}

### 200: thành công; kiểm tra data theo contract OpenAPI.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/seat-map
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"seatMapId":"{{seatMapId}}"}

### 400 CATALOG_EVENT_INPUT_INVALID: dữ liệu đầu vào không hợp lệ theo nội dung request bên dưới.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/seat-map
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{}

### 400 CATALOG_EVENT_INPUT_INVALID: seatMapId null
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/seat-map
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"seatMapId":null}

### 400 CATALOG_SEAT_MAP_ID_INVALID: ObjectId sai
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/seat-map
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"seatMapId":"wrong"}

### 404 CATALOG_SEAT_MAP_NOT_FOUND: không tìm thấy hoặc tài nguyên thuộc tổ chức/sự kiện khác.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/seat-map
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"seatMapId":"{{missingSeatMapId}}"}

### 409 CATALOG_EVENT_REVIEW_REQUIRED
PUT {{baseUrl}}/api/v1/organizations/current/events/{{reviewedEventId}}/seat-map
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"seatMapId":"{{seatMapId}}"}

### 403 ERR_FORBIDDEN
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/seat-map
Authorization: Bearer {{checkerToken}}
Content-Type: application/json

{"seatMapId":"{{seatMapId}}"}

### 401: thiếu token.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/seat-map
Content-Type: application/json

{"seatMapId":"{{seatMapId}}"}

### 403 CATALOG_ORGANIZATION_REQUIRED: tài khoản người mua không thuộc tổ chức.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/seat-map
Authorization: Bearer {{memberToken}}
Content-Type: application/json

{"seatMapId":"{{seatMapId}}"}
