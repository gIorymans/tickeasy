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

### 201: thêm suất nháp, header Location; clone sơ đồ nếu đã chọn. POST lặp tạo suất mới.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"startsAt":"2027-12-01T12:00:00Z","endsAt":"2027-12-01T15:00:00Z","checkinOpensAt":"2027-12-01T11:00:00Z","checkinClosesAt":"2027-12-01T15:00:00Z"}

### 400 CATALOG_SESSION_CHECKIN_CLOSES_AT_REQUIRED: thiếu trường; báo lỗi của trường đầu tiên theo thứ tự chữ cái.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"startsAt":"2027-12-01T12:00:00Z"}

### 400 ERR_REQUEST_BODY_INVALID: body null.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

null

### 400 CATALOG_SESSION_END_BEFORE_START: endsAt bằng startsAt.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"startsAt":"2027-12-01T12:00:00Z","endsAt":"2027-12-01T12:00:00Z","checkinOpensAt":"2027-12-01T11:00:00Z","checkinClosesAt":"2027-12-01T12:00:00Z"}

### 400 CATALOG_SESSION_CHECKIN_WINDOW_INVALID: checkinClosesAt không sau checkinOpensAt.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"startsAt":"2027-12-01T12:00:00Z","endsAt":"2027-12-01T15:00:00Z","checkinOpensAt":"2027-12-01T11:00:00Z","checkinClosesAt":"2027-12-01T11:00:00Z"}

### 400 ERR_REQUEST_BODY_INVALID: thời gian thiếu múi giờ.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"startsAt":"2027-12-01T12:00:00","endsAt":"2027-12-01T15:00:00Z","checkinOpensAt":"2027-12-01T11:00:00Z","checkinClosesAt":"2027-12-01T15:00:00Z"}

### 400 ERR_REQUEST_BODY_UNKNOWN_FIELD: field do server quản lý.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"startsAt":"2027-12-01T12:00:00Z","endsAt":"2027-12-01T15:00:00Z","checkinOpensAt":"2027-12-01T11:00:00Z","checkinClosesAt":"2027-12-01T15:00:00Z","sessionNo":1}

### 400 CATALOG_EVENT_ID_INVALID
POST {{baseUrl}}/api/v1/organizations/current/events/not-a-uuid/sessions
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"startsAt":"2027-12-01T12:00:00Z","endsAt":"2027-12-01T15:00:00Z","checkinOpensAt":"2027-12-01T11:00:00Z","checkinClosesAt":"2027-12-01T15:00:00Z"}

### 409 CATALOG_EVENT_REVIEW_REQUIRED: sự kiện từng duyệt; phải gửi yêu cầu duyệt thay đổi riêng.
POST {{baseUrl}}/api/v1/organizations/current/events/{{reviewedEventId}}/sessions
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"startsAt":"2027-12-01T12:00:00Z","endsAt":"2027-12-01T15:00:00Z","checkinOpensAt":"2027-12-01T11:00:00Z","checkinClosesAt":"2027-12-01T15:00:00Z"}

### 403 ERR_FORBIDDEN: tài khoản không có quyền ghi hoặc chưa được gán sự kiện.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions
Authorization: Bearer {{checkerToken}}
Content-Type: application/json

{"startsAt":"2027-12-01T12:00:00Z","endsAt":"2027-12-01T15:00:00Z","checkinOpensAt":"2027-12-01T11:00:00Z","checkinClosesAt":"2027-12-01T15:00:00Z"}

### 404 CATALOG_EVENT_NOT_FOUND
POST {{baseUrl}}/api/v1/organizations/current/events/{{missingEventId}}/sessions
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"startsAt":"2027-12-01T12:00:00Z","endsAt":"2027-12-01T15:00:00Z","checkinOpensAt":"2027-12-01T11:00:00Z","checkinClosesAt":"2027-12-01T15:00:00Z"}

### 401: thiếu token.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions
Content-Type: application/json

{"startsAt":"2027-12-01T12:00:00Z","endsAt":"2027-12-01T15:00:00Z","checkinOpensAt":"2027-12-01T11:00:00Z","checkinClosesAt":"2027-12-01T15:00:00Z"}

### 403 ERR_FORBIDDEN: vai trò người mua không nằm trong @RequireRole.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sessions
Authorization: Bearer {{memberToken}}
Content-Type: application/json

{"startsAt":"2027-12-01T12:00:00Z","endsAt":"2027-12-01T15:00:00Z","checkinOpensAt":"2027-12-01T11:00:00Z","checkinClosesAt":"2027-12-01T15:00:00Z"}
