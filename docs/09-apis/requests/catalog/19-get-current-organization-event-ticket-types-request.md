# Chuyển language mode sang HTTP để dùng Send Request.
# Cần eventId thuộc tổ chức và tài khoản mẫu trong README; GET không thay đổi dữ liệu.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@memberEmail = user@tickeasy.test
@memberPassword = P@ssw0rd
@eventId = 00000000-0000-4000-8000-000000000031
@missingEventId = 00000000-0000-4000-8000-000000000099
@organizerToken = {{loginOrganizer.response.body.data.accessToken}}
@memberToken = {{loginMember.response.body.data.accessToken}}

### Đăng nhập ban tổ chức
# @name loginOrganizer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{"email":"{{organizerEmail}}","password":"{{organizerPassword}}"}

### Đăng nhập tài khoản ngoài tổ chức
# @name loginMember
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{"email":"{{memberEmail}}","password":"{{memberPassword}}"}

### 200: data là danh sách hạng vé kèm priceTiers, có thể rỗng
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}

### 400 CATALOG_EVENT_ID_INVALID
GET {{baseUrl}}/api/v1/organizations/current/events/not-a-uuid/ticket-types
Authorization: Bearer {{organizerToken}}

### 404 CATALOG_EVENT_NOT_FOUND
GET {{baseUrl}}/api/v1/organizations/current/events/{{missingEventId}}/ticket-types
Authorization: Bearer {{organizerToken}}

### 403 ERR_FORBIDDEN: vai trò người mua không nằm trong @RequireRole (nhân viên chưa được gán sự kiện cũng nhận 403 ERR_FORBIDDEN)
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{memberToken}}

### 401 ERR_UNAUTHORIZED: thiếu Bearer token
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
