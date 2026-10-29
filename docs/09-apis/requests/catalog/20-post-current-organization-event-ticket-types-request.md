# Chuyển language mode sang HTTP để dùng Send Request.
# Cần eventId là DRAFT/REJECTED của tổ chức; các POST hợp lệ tạo thêm hạng vé mới.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@eventId = 00000000-0000-4000-8000-000000000031
@reviewedEventId = 00000000-0000-4000-8000-000000000014
@organizerToken = {{loginOrganizer.response.body.data.accessToken}}

### Đăng nhập ban tổ chức
# @name loginOrganizer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{"email":"{{organizerEmail}}","password":"{{organizerPassword}}"}

### 201: tạo hạng vé GA; POST lặp sẽ tạo ID khác
# @name createTicketType
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng kiểm tra","en":"Manual standing"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 400 CATALOG_TICKET_TYPE_INPUT_INVALID: thiếu trường bắt buộc
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Thiếu giá","en":"No price"}}

### 400 CATALOG_TICKET_TYPE_INPUT_INVALID: số lượng bằng 0
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng","en":"Standing"},"price":250000,"totalQuantity":0,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 409 CATALOG_EVENT_REVIEW_REQUIRED nếu sự kiện đã duyệt
POST {{baseUrl}}/api/v1/organizations/current/events/{{reviewedEventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng","en":"Standing"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

# Một request đơn lẻ không xác minh được xung đột cập nhật đồng thời.
