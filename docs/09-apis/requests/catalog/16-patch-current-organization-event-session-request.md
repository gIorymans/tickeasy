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

### 200: thành công; kiểm tra data theo contract OpenAPI.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/{{sessionId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"endsAt":"2027-12-01T16:00:00Z"}

### 400 CATALOG_SESSION_PATCH_EMPTY: body rỗng.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/{{sessionId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{}

### 400 CATALOG_SESSION_PATCH_EMPTY: null được coi như không gửi field.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/{{sessionId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"endsAt":null}

### 400 CATALOG_SESSION_CHECKIN_WINDOW_INVALID: kết quả sau khi gộp có checkinClosesAt không sau checkinOpensAt.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/{{sessionId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"checkinClosesAt":"2027-12-01T10:00:00Z"}

### 400 CATALOG_SESSION_END_BEFORE_START: kết quả sau khi gộp có endsAt không sau startsAt.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/{{sessionId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"endsAt":"2027-12-01T11:00:00Z"}

### 400 ERR_REQUEST_BODY_INVALID: thời gian sai định dạng.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/{{sessionId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"endsAt":"tomorrow"}

### 400 CATALOG_SESSION_ID_INVALID
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/not-a-uuid
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"endsAt":"2027-12-01T16:00:00Z"}

### 409 CATALOG_SESSION_STATE_CONFLICT: suất đã hủy hoặc đã hoàn thành.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/{{cancelledSessionId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"endsAt":"2027-12-01T16:00:00Z"}

### 400 ERR_REQUEST_BODY_UNKNOWN_FIELD: field thuộc API khác.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/{{sessionId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"seatMapId":"{{seatMapId}}"}

### 404 CATALOG_SESSION_NOT_FOUND: không tìm thấy hoặc tài nguyên thuộc tổ chức/sự kiện khác.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/{{missingSessionId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"endsAt":"2027-12-01T16:00:00Z"}

### 409 CATALOG_EVENT_REVIEW_REQUIRED
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{reviewedEventId}}/sessions/{{sessionId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"endsAt":"2027-12-01T16:00:00Z"}

### 403 ERR_FORBIDDEN
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/{{sessionId}}
Authorization: Bearer {{checkerToken}}
Content-Type: application/json

{"endsAt":"2027-12-01T16:00:00Z"}

### 401: thiếu token.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/{{sessionId}}
Content-Type: application/json

{}

### 403 ERR_FORBIDDEN: vai trò người mua không nằm trong @RequireRole.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions/{{sessionId}}
Authorization: Bearer {{memberToken}}
Content-Type: application/json

{"endsAt":"2027-12-01T16:00:00Z"}
