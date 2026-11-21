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
@sessionId = 00000000-0000-4000-8000-000000000a42
@missingSessionId = 00000000-0000-4000-8000-000000000a99
@cancelledSessionId = 00000000-0000-4000-8000-000000000a43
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

### 200: xóa mềm suất nháp, message "Session deleted", không có data; chỉ dùng session dành cho kiểm tra thủ công.
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/{{sessionId}}
Authorization: Bearer {{organizerToken}}

### 404 CATALOG_SESSION_NOT_FOUND: không tìm thấy hoặc tài nguyên thuộc tổ chức/sự kiện khác.
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/{{sessionId}}
Authorization: Bearer {{organizerToken}}

### 404 CATALOG_SESSION_NOT_FOUND: không tìm thấy hoặc tài nguyên thuộc tổ chức/sự kiện khác.
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/{{missingSessionId}}
Authorization: Bearer {{organizerToken}}

### 400 CATALOG_EVENT_ID_INVALID
DELETE {{baseUrl}}/api/v1/organizations/current/events/not-a-uuid/sessions/{{sessionId}}
Authorization: Bearer {{organizerToken}}

### 409 CATALOG_SESSION_STATE_CONFLICT: suất đã hủy hoặc đã hoàn thành.
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/{{cancelledSessionId}}
Authorization: Bearer {{organizerToken}}

### 400 CATALOG_SESSION_ID_INVALID
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/not-a-uuid
Authorization: Bearer {{organizerToken}}

### 409 CATALOG_EVENT_REVIEW_REQUIRED: sự kiện từng duyệt; phải gửi yêu cầu duyệt thay đổi riêng.
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{reviewedEventId}}/sessions/{{sessionId}}
Authorization: Bearer {{organizerToken}}

### 403 ERR_FORBIDDEN: tài khoản không có quyền ghi hoặc chưa được gán sự kiện.
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/{{sessionId}}
Authorization: Bearer {{checkerToken}}

### 401: thiếu token.
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/{{sessionId}}

### 403 ERR_FORBIDDEN: vai trò người mua không nằm trong @RequireRole.
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/{{sessionId}}
Authorization: Bearer {{memberToken}}
