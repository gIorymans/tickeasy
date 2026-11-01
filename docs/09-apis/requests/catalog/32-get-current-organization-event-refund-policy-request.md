# Chuyển language mode sang HTTP để dùng Send Request.
# Cần eventId thuộc tổ chức và bản ghi FINANCE_DEFAULTS trong platform_configs để có maxRefundRateBp, configVersion.
# Event chưa lưu chính sách trả NON_REFUNDABLE mặc định (version null, tiers rỗng, description null).
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@checkerEmail = checker@tickeasy.test
@eventId = 00000000-0000-4000-8000-000000000031
@missingEventId = 00000000-0000-4000-8000-000000000099
@organizerToken = {{loginOrganizer.response.body.data.accessToken}}
@checkerToken = {{loginChecker.response.body.data.accessToken}}

### Đăng nhập ban tổ chức
# @name loginOrganizer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{"email":"{{organizerEmail}}","password":"{{organizerPassword}}"}

### Đăng nhập nhân viên soát vé
# Tài khoản chưa được gán event 31.
# @name loginChecker
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{"email":"{{checkerEmail}}","password":"{{organizerPassword}}"}

### 200: chính sách hoàn vé
# data gồm type, version, configVersion, description, tiers (xa giờ diễn nhất trước), maxRefundRateBp (trần hiện tại của nền tảng, ví dụ 8000).
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer {{organizerToken}}

### 403 ERR_FORBIDDEN: nhân viên soát vé chưa được gán event
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer {{checkerToken}}

### 404 CATALOG_EVENT_NOT_FOUND
GET {{baseUrl}}/api/v1/organizations/current/events/{{missingEventId}}/refund-policy
Authorization: Bearer {{organizerToken}}

### 400 CATALOG_EVENT_ID_INVALID
GET {{baseUrl}}/api/v1/organizations/current/events/not-a-uuid/refund-policy
Authorization: Bearer {{organizerToken}}

### 401 ERR_UNAUTHORIZED: thiếu token
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy

### 401 ERR_UNAUTHORIZED: token sai cố ý
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer invalid-token
