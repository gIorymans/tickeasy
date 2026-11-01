# Chuyển language mode sang HTTP để dùng Send Request.
# Cần eventId nháp (DRAFT/REJECTED) của tổ chức. Các request chuẩn bị tạo thêm hạng vé và ưu đãi nhóm trong event.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@checkerEmail = checker@tickeasy.test
@eventId = 00000000-0000-4000-8000-000000000031
@missingEventId = 00000000-0000-4000-8000-000000000099
@ticketTypeId = {{createTicketType.response.body.data.id}}
@organizerToken = {{loginOrganizer.response.body.data.accessToken}}
@checkerToken = {{loginChecker.response.body.data.accessToken}}

### Đăng nhập ban tổ chức
# Mong đợi 200, data.accessToken.
# @name loginOrganizer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{"email":"{{organizerEmail}}","password":"{{organizerPassword}}"}

### Đăng nhập nhân viên soát vé
# Mong đợi 200, data.accessToken. Tài khoản chưa được gán event 31.
# @name loginChecker
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{"email":"{{checkerEmail}}","password":"{{organizerPassword}}"}

### 201: chuẩn bị hạng vé giá 250000; ghi dữ liệu, tạo thêm một hạng vé trong event
# @name createTicketType
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng ưu đãi nhóm","en":"Group offer standing"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 201: chuẩn bị ưu đãi nhóm cho hạng vé vừa tạo; ghi dữ liệu
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{ticketTypeId}}","minQuantity":4,"discountType":"PERCENTAGE","discountRateBp":1000}

### 200: danh sách ưu đãi nhóm của event
# data là mảng; mỗi phần tử có id, ticketTypeId, minQuantity, discountType, discountRateBp/discountAmount (một trong hai, cái còn lại null), currency VND.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}

### 403 ERR_FORBIDDEN: nhân viên soát vé chưa được gán event
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{checkerToken}}

### 404 CATALOG_EVENT_NOT_FOUND: event không tồn tại hoặc thuộc tổ chức khác
GET {{baseUrl}}/api/v1/organizations/current/events/{{missingEventId}}/group-discounts
Authorization: Bearer {{organizerToken}}

### 400 CATALOG_EVENT_ID_INVALID: eventId không phải UUID
GET {{baseUrl}}/api/v1/organizations/current/events/not-a-uuid/group-discounts
Authorization: Bearer {{organizerToken}}

### 401 ERR_UNAUTHORIZED: thiếu token
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts

### 401 ERR_UNAUTHORIZED: token sai cố ý
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer invalid-token
