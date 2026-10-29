# Chuyển language mode sang HTTP để dùng Send Request.
# Cần eventId thuộc tổ chức. Event chưa từng lưu chính sách trả giá trị mặc định không giới hạn.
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

### 200: chính sách bán vé
# Chưa lưu: data = {"maxTicketsPerAccount":null,"waitingRoomEnabled":false,"recipientIdentityRequired":false}. Sau khi chạy file 31 trả giá trị đã lưu.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy
Authorization: Bearer {{organizerToken}}

### 403 ERR_FORBIDDEN: nhân viên soát vé chưa được gán event
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy
Authorization: Bearer {{checkerToken}}

### 404 CATALOG_EVENT_NOT_FOUND
GET {{baseUrl}}/api/v1/organizations/current/events/{{missingEventId}}/sales-policy
Authorization: Bearer {{organizerToken}}

### 400 CATALOG_EVENT_ID_INVALID
GET {{baseUrl}}/api/v1/organizations/current/events/not-a-uuid/sales-policy
Authorization: Bearer {{organizerToken}}

### 401 ERR_UNAUTHORIZED: thiếu token
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy

### 401 ERR_UNAUTHORIZED: token sai cố ý
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy
Authorization: Bearer invalid-token
