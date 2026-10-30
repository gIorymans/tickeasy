# Chuyển language mode sang HTTP để dùng Send Request.
# Cần eventId nháp (DRAFT/REJECTED); reviewedEventId là event đã duyệt (cùng dữ liệu với file 11, 18, 20).
# Request chuẩn bị tạo hạng vé và một ưu đãi nhóm dành riêng cho DELETE; DELETE xóa hẳn ưu đãi đó.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@checkerEmail = checker@tickeasy.test
@eventId = 00000000-0000-4000-8000-000000000031
@reviewedEventId = 00000000-0000-4000-8000-000000000014
@missingGroupDiscountId = 507f1f77bcf86cd799439099
@ticketTypeId = {{createTicketType.response.body.data.id}}
@groupDiscountId = {{createGroupDiscount.response.body.data.id}}
@organizerToken = {{loginOrganizer.response.body.data.accessToken}}
@checkerToken = {{loginChecker.response.body.data.accessToken}}

### Đăng nhập ban tổ chức
# @name loginOrganizer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{"email":"{{organizerEmail}}","password":"{{organizerPassword}}"}

### Đăng nhập nhân viên soát vé
# @name loginChecker
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{"email":"{{checkerEmail}}","password":"{{organizerPassword}}"}

### 201: chuẩn bị hạng vé để xóa ưu đãi; ghi dữ liệu
# @name createTicketType
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng để xóa ưu đãi","en":"Standing to delete offer"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 201: chuẩn bị ưu đãi nhóm để xóa; ghi dữ liệu
# @name createGroupDiscount
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{ticketTypeId}}","minQuantity":4,"discountType":"PERCENTAGE","discountRateBp":1000}

### 403 ERR_FORBIDDEN: nhân viên soát vé không có quyền xóa
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/{{groupDiscountId}}
Authorization: Bearer {{checkerToken}}

### 401 ERR_UNAUTHORIZED: thiếu token
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/{{groupDiscountId}}

### 200: xóa ưu đãi nhóm (ghi dữ liệu); body là ApiResponse không có data; hạng vé vẫn còn và có thể tạo lại ưu đãi mới
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/{{groupDiscountId}}
Authorization: Bearer {{organizerToken}}

### 404 CATALOG_GROUP_DISCOUNT_NOT_FOUND: gửi lại sau request 200 (không idempotent theo mã trạng thái)
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/{{groupDiscountId}}
Authorization: Bearer {{organizerToken}}

### 404 CATALOG_GROUP_DISCOUNT_NOT_FOUND: ID hợp lệ nhưng không tồn tại
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/{{missingGroupDiscountId}}
Authorization: Bearer {{organizerToken}}

### 400 CATALOG_GROUP_DISCOUNT_ID_INVALID
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/bad-id
Authorization: Bearer {{organizerToken}}

### 400 CATALOG_EVENT_ID_INVALID
DELETE {{baseUrl}}/api/v1/organizations/current/events/not-a-uuid/group-discounts/{{missingGroupDiscountId}}
Authorization: Bearer {{organizerToken}}

### 409 CATALOG_EVENT_REVIEW_REQUIRED: event đã duyệt không xóa trực tiếp
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{reviewedEventId}}/group-discounts/{{missingGroupDiscountId}}
Authorization: Bearer {{organizerToken}}
